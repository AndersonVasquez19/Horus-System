"""Pruebas de contrato del Prompt v2 de Gemini (`app/services/prompts.py`).

Asegura que el `system_text` v2:
- cubre todas las guardas de Laravel, `test_redaccion_clara` y renderizado en texto plano;
- nunca escribe canales literales fuera de `PublicContact`;
- limpia Markdown accidental sin corromper datos ni enlaces oficiales;
- rechaza rutas del sitio y meta-frases prohibidas en `_validate_grounded_text`;
- expone `prompt_version` en `/api/v1/metrics` y en la clave de caché de Gemini.
"""

from __future__ import annotations

import json
import re

import httpx
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app
from app.services.chat_engine import AdvisorEngine
from app.services.contact import PublicContact
from app.services.gemini import ABSTENTION_INTENTS, GeminiSelector, _validate_grounded_text, sent_sources
from app.services.prompts import (
    PROMPT_VERSION,
    build_grounded_system_prompt,
    strip_accidental_markdown,
)
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2, KEY_TEST, _gemini_json_response


def test_prompt_v2_contiene_las_6_secciones_y_guardas_criticas() -> None:
    contact = PublicContact.from_mapping(None)
    prompt = build_grounded_system_prompt(contact, include_examples=True)
    for tag in (
        "<ROL_Y_ESTILO>",
        "<ALCANCE_DE_HORUS>",
        "<REGLAS_DE_EVIDENCIA_Y_SEGURIDAD>",
        "<ANTI_RECHAZO_REDACCION>",
        "<TARJETAS_Y_CONSULTAS_MIXTAS>",
        "<CALIBRACION_BREVE>",
    ):
        assert tag in prompt
    assert "Markdown" in prompt
    assert "cupos" in prompt
    assert contact.phone in prompt
    assert contact.email in prompt
    assert "recommended_ids" in prompt

    compact = build_grounded_system_prompt(contact, include_examples=False)
    assert "<CALIBRACION_BREVE>" not in compact
    assert len(compact) < len(prompt)


def test_strip_accidental_markdown_limpia_formato_sin_danar_contenido() -> None:
    raw = "## Recomendación\nTe recomiendo **«Comunicación»** (`2 semanas`) en modalidad *presencial*. Ver [cursos](/educacion/cursos)."
    cleaned = strip_accidental_markdown(raw)
    assert "**" not in cleaned
    assert "`" not in cleaned
    assert "##" not in cleaned
    assert "/educacion/cursos" not in cleaned
    assert "«Comunicación»" in cleaned
    assert "2 semanas" in cleaned
    assert "presencial" in cleaned


def test_validate_grounded_text_rechaza_rutas_y_metafrases() -> None:
    assert not _validate_grounded_text("Revisa los cursos en /educacion/cursos.")
    assert not _validate_grounded_text("Consulta nuestra política en /legales/politicas-devolucion.")
    assert not _validate_grounded_text("Según la web, atendemos de lunes a viernes.")
    assert not _validate_grounded_text("Según las fuentes, el curso es virtual.")
    assert not _validate_grounded_text("Fuente: Horario de atención.")
    assert _validate_grounded_text("«Matemática» se dicta en modalidad virtual en el horario de 3:00 p. m. a 5:00 p. m.")


def test_gemini_limpia_markdown_accidental_antes_de_devolver_respuesta() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return _gemini_json_response({
            "answer": "Te recomiendo **«Comunicación»**, con duración de `2 semanas` en el horario de 2:00 p. m. a 5:00 p. m.",
            "source_ids": ["cat_curso_publicacion_1"],
            "recommended_ids": ["cat_curso_publicacion_1"],
            "intent": "course_recommendation",
            "abstained": False,
        })

    selector = GeminiSelector(SecretStr(KEY_TEST), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True)
    engine = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)
    reply = engine.chat("¿Qué curso me recomiendas que sea corto en las tardes?")
    assert "**" not in reply.answer
    assert "`" not in reply.answer
    assert "«Comunicación»" in reply.answer
    assert selector.metrics_snapshot()["prompt_version"] == PROMPT_VERSION
    assert selector.metrics_snapshot()["answered"] == 1


def test_metrics_endpoint_expone_prompt_version() -> None:
    token = "t" * 40
    app = create_app(Settings(service_token=SecretStr(token)))
    with TestClient(app) as client:
        res = client.get("/api/v1/metrics", headers={"X-Horus-Service-Token": token})
        assert res.status_code == 200
        assert res.json()["prompt_version"] == PROMPT_VERSION


# --- Prompt v3 (P1 ejemplos con entrada y salida, P2 datos ficticios, P3 entrada explicada, P5 abstención) ---


def _prompt() -> str:
    return build_grounded_system_prompt(PublicContact.from_mapping(None), include_examples=True)


def _ejemplos() -> list[tuple[dict, dict]]:
    bloque = _prompt().split("<CALIBRACION_BREVE>")[1].split("</CALIBRACION_BREVE>")[0]
    lineas = [linea.strip() for linea in bloque.splitlines()]
    entradas = [json.loads(linea.removeprefix("Entrada: ")) for linea in lineas if linea.startswith("Entrada: ")]
    salidas = [json.loads(linea.removeprefix("Salida: ")) for linea in lineas if linea.startswith("Salida: ")]
    assert len(entradas) == len(salidas) >= 3
    return list(zip(entradas, salidas, strict=True))


def test_cada_ejemplo_muestra_entrada_y_salida_coherentes() -> None:
    for entrada, salida in _ejemplos():
        assert entrada["consulta"] and isinstance(entrada["fuentes"], list)
        assert set(salida) == {"answer", "source_ids", "recommended_ids", "intent", "abstained"}
        assert set(salida["source_ids"]) <= {f["id"] for f in entrada["fuentes"]}
        assert set(salida["recommended_ids"]) <= set(salida["source_ids"])
        if salida["abstained"]:
            assert salida["intent"] in ABSTENTION_INTENTS
        else:
            assert salida["source_ids"] and salida["intent"] != "out_of_scope"


def test_los_ejemplos_usan_solo_datos_ficticios() -> None:
    texto = json.dumps(_ejemplos(), ensure_ascii=False)
    for real in ("cat_curso", "Matemática", "Comunicación", "horario_atencion", "faq_"):
        assert real not in texto
    sin_contacto = texto.replace(PublicContact.from_mapping(None).phone, "").replace(PublicContact.from_mapping(None).email, "")
    assert not re.search(r"\d", sin_contacto)


def test_un_marcador_de_ejemplo_nunca_llega_al_visitante() -> None:
    assert not _validate_grounded_text("Te recomiendo «NOMBRE_CURSO_A», que es virtual.")
    assert not _validate_grounded_text("Atendemos en HORARIO_PUBLICADO.")


def test_el_prompt_explica_todos_los_campos_que_envia_el_motor() -> None:
    enviados: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        cuerpo = json.loads(request.content)
        entrada = json.loads(cuerpo["contents"][0]["parts"][0]["text"])
        entrada["fuentes"] = sent_sources(cuerpo["systemInstruction"]["parts"][0]["text"])
        enviados.append(entrada)
        return httpx.Response(500)

    selector = GeminiSelector(SecretStr(KEY_TEST), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True,
                              cooldown_seconds=0)
    selector.respond(
        "¿y es virtual?",
        [r for r in make_engine(CATALOGO_RONDA2).kb.records if r.source.kind == "catalogo_laravel"][:3],
        office_status="estado", focus_titles=["tema"], profile_summary={"modalidad_preferida": "virtual"},
        suggested_recommendations=[{"id": "x", "titulo": "t", "motivo": "m"}],
    )
    entrada = _prompt().split("<ENTRADA>")[1].split("</ENTRADA>")[0]
    campos = set(enviados[0]) | {campo for fuente in enviados[0]["fuentes"] for campo in fuente}
    assert "tema_en_foco" in campos
    assert not [c for c in sorted(campos) if f"`{c}`" not in entrada]


def test_el_prompt_fija_que_intenciones_admiten_abstencion() -> None:
    seccion = _prompt().split("<INTENCION_Y_ABSTENCION>")[1].split("</INTENCION_Y_ABSTENCION>")[0]
    for intent in ABSTENTION_INTENTS:
        assert intent in seccion


def test_el_prompt_no_crece_mas_de_un_cuarto_respecto_a_v2() -> None:
    assert len(_prompt()) <= int(4698 * 1.25)


# --- Prompt v4: no convertir la falta de datos en un «no lo ofrecemos» ---


def test_el_prompt_no_dicta_que_servicios_no_existen() -> None:
    """La lista «Temas que NO ofreces» acabó repetida al visitante como un hecho, sin fuente."""
    prompt = _prompt()
    for dictado in ("NO ofreces", "bolsa de trabajo", "garantía laboral", "instalación de cámaras"):
        assert dictado not in prompt
    alcance = prompt.split("<ALCANCE_DE_HORUS>")[1].split("</ALCANCE_DE_HORUS>")[0]
    assert "ni que no lo ofrece" in alcance and "No tengo ese dato confirmado" in alcance


def test_los_ejemplos_no_niegan_que_exista_un_servicio() -> None:
    respuestas = " ".join(salida["answer"] for _, salida in _ejemplos())
    assert not re.search(r"\bNo (?:tengo un curso|tenemos|ofrecemos|contamos|hay)\b", respuestas)


# --- Prompt v5: escribir como la ficha para que los controles no descarten respuestas correctas ---


def _seccion(nombre: str) -> str:
    return _prompt().split(f"<{nombre}>")[1].split(f"</{nombre}>")[0]


def test_el_prompt_pide_las_cantidades_como_estan_en_la_ficha() -> None:
    """Con la v4, «quince días» u «ocho semanas» se descartaban porque las fichas usan cifras."""
    reglas = _seccion("ANTI_RECHAZO_REDACCION")
    assert "si está en cifras, usa cifras" in reglas
    for invitacion in ("escritos en palabras", "«dos»", "«tres»", "«cinco»"):
        assert invitacion not in _prompt()
    assert PROMPT_VERSION.endswith(".v6")


def test_el_prompt_pide_no_repetir_los_dias_del_visitante() -> None:
    reglas = _seccion("ANTI_RECHAZO_REDACCION")
    assert "No repitas días que dijo la persona" in reglas and "«el horario que buscas»" in reglas


def test_el_prompt_pide_respaldo_de_la_ficha_para_decir_que_un_curso_encaja() -> None:
    reglas = _seccion("REGLAS_DE_EVIDENCIA_Y_SEGURIDAD")
    assert "cubre una necesidad, mejora una habilidad o evita un día si su ficha no lo dice" in reglas


def test_los_controles_de_cantidades_y_dias_no_se_relajan() -> None:
    from app.services.gemini import grounded_rejection

    registros = [r for r in make_engine(CATALOGO_RONDA2).kb.records if r.id == "faq_comprobantes"]
    for texto in ("Dura quince semanas.", "Se dicta los lunes."):
        assert grounded_rejection(texto, registros, "", PublicContact.from_mapping(None)) == "calendario_sin_evidencia"
