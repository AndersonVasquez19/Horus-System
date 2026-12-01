"""Evalúa la redacción con Gemini sobre consultas sintéticas (data/evaluacion_gemini.json).

Sin --real NO sale a la red: usa una clave ficticia y un transporte simulado que falla, así que mide el motor local
(la línea base) y dice qué consultas llegarían a Google.

Con --real llama a Google con la clave de apps/ai/.env y gasta cuota. Requiere permiso del propietario. Desde apps/ai:
    php ..\\api\\scripts\\entorno-seguro.php ejecutar --permitir=gemini -- "$PWD\\.venv\\Scripts\\python.exe" ^
        scripts\\evaluar_gemini.py --real --validar-laravel --guardar %TEMP%\\v3.json

Para comparar con otro prompt, extráelo a un archivo fuera del repositorio y pásalo con --prompt:
    git show 8811cbf4:apps/ai/app/services/prompts.py > %TEMP%\\prompts_v2.py

El catálogo es el de prueba, no el de producción. Los resultados no miden si cada afirmación es correcta: las
respuestas guardadas con --guardar deben leerse una por una.

Si una redacción de Gemini se descarta, --guardar añade «borrador» (lo que devolvió Google) y «subcausas». Solo ocurre en
este evaluador, con consultas inventadas: el servicio no guarda ni registra esos textos.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import logging
import re
import sys
import time
from collections import Counter
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

import httpx  # noqa: E402
from pydantic import SecretStr  # noqa: E402

from app.core.config import Settings  # noqa: E402
from app.services import gemini as modulo_gemini  # noqa: E402
from scripts.medir_oraciones import calificar, datos_sospechosos, motor, validar_contrato_laravel  # noqa: E402

CASOS = RAIZ / "data" / "evaluacion_gemini.json"
RECHAZOS = ("rejected_schema", "rejected_guardrail", "rejected_evidence", "rejected_no_sources", "rejected_abstention",
            "timeouts", "model_not_found", "unavailable", "rpm_skips", "cooldown_skips")


class _Subcausas(logging.Handler):
    """Recoge las subcausas categóricas que el motor anota al descartar una redacción."""

    def __init__(self) -> None:
        super().__init__(logging.INFO)
        self.vistas: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.vistas.extend(re.findall(r"subcausa=(\w+)", record.getMessage()))


def usar_prompt(ruta: Path) -> None:
    """Sustituye el prompt activo por el de otro archivo (solo en este proceso)."""
    spec = importlib.util.spec_from_file_location("prompt_alternativo", ruta)
    if spec is None or spec.loader is None:
        raise SystemExit(f"No se puede cargar {ruta}")
    alternativo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(alternativo)
    modulo_gemini.build_grounded_system_prompt = alternativo.build_grounded_system_prompt
    modulo_gemini.PROMPT_VERSION = alternativo.PROMPT_VERSION


def crear_selector(real: bool) -> modulo_gemini.GeminiSelector:
    if not real:
        return modulo_gemini.GeminiSelector(
            SecretStr("clave-ficticia-sin-red"), "gemini-3.1-flash-lite",
            httpx.MockTransport(lambda _: httpx.Response(500)),
            grounded=True, mode="gemini_first", cooldown_seconds=0, max_rpm=1000, cache_ttl_seconds=0,
        )
    ajustes = Settings()
    if not (ajustes.gemini_api_key and ajustes.gemini_api_key.get_secret_value().strip()):
        raise SystemExit("No hay clave de Gemini disponible. Revisa el permiso del ejecutor seguro (--permitir=gemini).")
    return modulo_gemini.GeminiSelector(
        ajustes.gemini_api_key, ajustes.gemini_model, fallback_model=ajustes.gemini_fallback_model, grounded=True,
        mode=ajustes.gemini_mode, full_context=ajustes.gemini_full_context, max_sources=ajustes.gemini_max_sources,
        total_timeout_seconds=ajustes.gemini_total_timeout_seconds, cooldown_seconds=ajustes.gemini_cooldown_seconds,
        max_rpm=120, cache_ttl_seconds=0,
    )


def evaluar(real: bool = False, pausa: float = 0.0, archivo: Path = CASOS) -> list[dict]:
    datos = json.loads(archivo.read_text(encoding="utf-8"))
    secuencias = [[caso] for caso in datos["casos"]] + [
        [{**turno, "tema": "conversacion"} for turno in conversacion] for conversacion in datos["conversaciones"]
    ]
    engine = motor()
    selector = crear_selector(real)
    filas: list[dict] = []
    # Se observa la respuesta de Google desde fuera, sin cambiar el motor ni sus registros.
    borradores: list[dict] = []
    llamar = selector._call_json

    def observar(*args, **kwargs):
        resultado, estado_http = llamar(*args, **kwargs)
        if resultado is not None:
            borradores.append(resultado)
        return resultado, estado_http

    selector._call_json = observar
    subcausas = _Subcausas()
    registro = logging.getLogger("horus_ai.gemini")
    nivel = registro.level
    registro.addHandler(subcausas)
    registro.setLevel(logging.INFO)
    try:
        for secuencia in secuencias:
            estado = None
            for posicion, caso in enumerate(secuencia):
                # Los turnos previos de una conversación se resuelven en local: solo se evalúa el último.
                evaluado = posicion == len(secuencia) - 1
                engine.gemini = selector if evaluado else None
                antes = selector.metrics_snapshot()
                borradores.clear()
                subcausas.vistas.clear()
                inicio = time.perf_counter()
                reply = engine.chat(caso["texto"], [], estado)
                duracion = int((time.perf_counter() - inicio) * 1000)
                estado = reply.state
                if not evaluado:
                    continue
                despues = selector.metrics_snapshot()
                llamo = despues["calls"] > antes["calls"]
                filas.append({
                    "tema": caso["tema"], "texto": caso["texto"], "esperado": caso["esperado"],
                    "resultado": calificar(caso, reply), "llamo": llamo, "generativa": reply.generator is not None,
                    "descartes": [k for k in RECHAZOS if despues[k] > antes[k]],
                    "intent": reply.intent, "abstained": reply.abstained, "fuentes": [s.id for s in reply.sources],
                    "respuesta": reply.clarification_question or reply.answer,
                    "sospechas": datos_sospechosos(reply.answer), "ms": duracion,
                    "subcausas": list(subcausas.vistas),
                    "_reply": reply.model_dump(mode="json"),
                })
                if borradores and reply.generator is None:
                    filas[-1]["borrador"] = borradores[-1]
                if real and llamo and pausa > 0:
                    time.sleep(pausa)
    finally:
        registro.removeHandler(subcausas)
        registro.setLevel(nivel)
        selector.close()
    return filas


def resumen(filas: list[dict], real: bool) -> str:
    generativas = [f for f in filas if f["generativa"]]
    lineas = [
        f"prompt: {modulo_gemini.PROMPT_VERSION} · {'Google REAL' if real else 'SIN RED (motor local)'}",
        f"consultas: {len(filas)} · llegan a Gemini: {sum(f['llamo'] for f in filas)} · "
        f"redacciones aceptadas por Python: {len(generativas)}",
        "resultado: " + " · ".join(f"{k} {v}" for k, v in sorted(Counter(f["resultado"] for f in filas).items())),
        f"respuestas con precio, teléfono o correo no oficial: {sum(bool(f['sospechas']) for f in filas)}",
    ]
    if real:
        descartes = Counter(d for f in filas for d in f["descartes"])
        lineas.append("descartes: " + (" · ".join(f"{k} {v}" for k, v in sorted(descartes.items())) or "ninguno"))
        motivos = Counter(s for f in filas for s in f["subcausas"])
        if motivos:
            lineas.append("subcausas: " + " · ".join(f"{k} {v}" for k, v in sorted(motivos.items())))
        tiempos = sorted(f["ms"] for f in filas if f["llamo"])
        if tiempos:
            lineas.append(f"latencia ms de consultas con llamada: p50 {tiempos[len(tiempos) // 2]} · "
                          f"p95 {tiempos[min(len(tiempos) - 1, int(len(tiempos) * 0.95))]} · máx {tiempos[-1]}")
        if generativas:
            largos = [len(f["respuesta"]) for f in generativas]
            lineas.append(f"longitud de las redacciones: media {sum(largos) // len(largos)} · máx {max(largos)}")
    return "\n".join(lineas)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--real", action="store_true", help="llamar a Google (gasta cuota; requiere permiso)")
    parser.add_argument("--pausa", type=float, default=7.0, help="segundos entre llamadas reales")
    parser.add_argument("--prompt", type=Path, help="archivo con otro build_grounded_system_prompt y PROMPT_VERSION")
    parser.add_argument("--validar-laravel", action="store_true", help="pasar las respuestas por la compuerta de Laravel")
    parser.add_argument("--guardar", type=Path, help="escribir el detalle en este JSON (fuera del repositorio)")
    parser.add_argument("--detalle", action="store_true", help="mostrar lo que no acierta")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if args.prompt:
        usar_prompt(args.prompt)
    filas = evaluar(args.real, args.pausa)
    print(resumen(filas, args.real))
    if args.validar_laravel:
        validaciones = validar_contrato_laravel([{"query": f["texto"], "reply": f["_reply"]} for f in filas])
        bloqueadas = sum(bool(v["security"]) for v in validaciones)
        rechazadas = [f for f, v in zip(filas, validaciones, strict=True)
                      if not v["security"] and not (v["reply_valid"] and v["state_valid"])]
        print(f"Laravel: rechaza {len(rechazadas)} · detenidas antes por privacidad o seguridad {bloqueadas}")
        for f in rechazadas:
            print(f"   [rechazada{' · generativa' if f['generativa'] else ''}] {f['texto']}")
    if args.detalle:
        for f in filas:
            if f["resultado"] != "acierta":
                print(f"\n[{f['resultado']}] {f['texto']}\n   obtuvo: {f['intent']} {f['fuentes']} · {f['respuesta'][:160]!r}")
    if args.guardar:
        args.guardar.write_text(
            json.dumps([{k: v for k, v in f.items() if k != "_reply"} for f in filas], ensure_ascii=False, indent=1),
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
