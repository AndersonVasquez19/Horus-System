"""Fiabilidad de la capa generativa (fase 1): plazo total, respaldo local, contacto único y diagnóstico."""

from __future__ import annotations

import json
import logging
import re
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app
from app.services.chat_engine import AdvisorEngine
from app.services.gemini import GeminiSelector, _thinking_config
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2, KEY_TEST, _gemini_json_response

CONSULTA = "¿Qué curso me recomiendas que sea corto en las tardes?"
REDACCION = {
    "answer": "Te recomiendo «Comunicación», que se ajusta a lo que buscas.",
    "source_ids": ["cat_curso_publicacion_1"],
    "recommended_ids": ["cat_curso_publicacion_1"],
    "intent": "course_recommendation",
    "abstained": False,
}


def _selector(handler, **kwargs) -> GeminiSelector:
    return GeminiSelector(
        SecretStr(KEY_TEST), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True, **kwargs
    )


def _motor(selector: GeminiSelector | None) -> AdvisorEngine:
    return AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)


def _lenta(segundos: float):
    def handler(_request: httpx.Request) -> httpx.Response:
        time.sleep(segundos)
        return _gemini_json_response(REDACCION)

    return handler


def test_el_plazo_total_se_cumple_aunque_google_tarde_mas() -> None:
    selector = _selector(_lenta(2.5), total_timeout_seconds=0.8)
    motor = _motor(selector)
    inicio = time.monotonic()
    reply = motor.chat(CONSULTA)
    assert time.monotonic() - inicio < 1.5
    assert reply.generator is None and reply.answer
    assert selector.metrics_snapshot()["timeouts"] == 1


def test_una_respuesta_de_un_segundo_y_medio_se_sigue_aceptando() -> None:
    """Máximo observado en producción (1502 ms): el plazo nuevo no puede dejarlo fuera."""
    selector = _selector(_lenta(1.5))
    assert _motor(selector).chat(CONSULTA).generator == "gemini"


def test_el_plazo_de_gemini_cabe_en_el_de_laravel() -> None:
    config = (Path(__file__).parents[2] / "api" / "config" / "horus-advisor.php").read_text(encoding="utf-8")
    laravel = float(re.search(r"'HORUS_ADVISOR_TIMEOUT', ([\d.]+)\)", config).group(1))
    assert Settings().gemini_total_timeout_seconds <= laravel - 0.4


def test_los_tiempos_agotados_no_apartan_el_modelo() -> None:
    """Una racha lenta no puede dejar las consultas siguientes sin Gemini."""
    llamadas: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        llamadas.append(request.url.path)
        if len(llamadas) <= 2:
            raise httpx.ReadTimeout("sintético", request=request)
        return _gemini_json_response(REDACCION)

    selector = _selector(handler, max_rpm=50, cache_ttl_seconds=0)
    motor = _motor(selector)
    respuestas = [motor.chat(CONSULTA) for _ in range(3)]
    assert [r.generator for r in respuestas] == [None, None, "gemini"]
    assert "gemini-3.1-flash-lite" in llamadas[-1]
    metricas = selector.metrics_snapshot()
    assert metricas["timeouts"] == 2 and metricas["cooldown_skips"] == 0
    assert metricas["active_cooldowns_seconds"] == {}


def test_un_404_prueba_el_otro_modelo_y_aparta_el_inexistente(caplog) -> None:
    llamadas: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        llamadas.append(request.url.path)
        if "gemini-3.1-flash-lite" in request.url.path:
            return httpx.Response(404)
        return _gemini_json_response(REDACCION)

    selector = _selector(handler, fallback_model="gemini-3.5-flash-lite", cache_ttl_seconds=0)
    motor = _motor(selector)
    with caplog.at_level(logging.WARNING, logger="horus_ai.gemini"):
        assert motor.chat(CONSULTA).generator == "gemini"
        assert motor.chat(CONSULTA).generator == "gemini"
    assert sum("gemini-3.1-flash-lite" in p for p in llamadas) == 1
    metricas = selector.metrics_snapshot()
    assert metricas["model_not_found"] == 1
    assert metricas["active_cooldowns_seconds"]["gemini-3.1-flash-lite"] > 3000
    assert any(
        r.levelno == logging.WARNING and "model_not_found model=gemini-3.1-flash-lite" in r.getMessage()
        for r in caplog.records
    )


def test_un_respaldo_inexistente_no_se_vuelve_a_llamar() -> None:
    llamadas: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        llamadas.append(request.url.path)
        if "gemini-3.5-flash-lite" in request.url.path:
            return httpx.Response(404)
        return httpx.Response(503) if len(llamadas) == 1 else _gemini_json_response(REDACCION)

    selector = _selector(handler, fallback_model="gemini-3.5-flash-lite", cooldown_seconds=120)
    motor = _motor(selector)
    assert motor.chat(CONSULTA).generator is None
    assert motor.chat(CONSULTA).generator is None  # principal apartado por el 503, respaldo por el 404
    assert sum("gemini-3.5-flash-lite" in p for p in llamadas) == 1
    assert selector.metrics_snapshot()["cooldown_skips"] == 1


def test_los_modelos_predeterminados() -> None:
    """Medido el 29/11: el 3.5 respondió a tiempo; el 3.1 agotó el plazo con frecuencia y los 2.5 daban 404."""
    principal = Settings.model_fields["gemini_model"].default
    respaldo = Settings.model_fields["gemini_fallback_model"].default
    assert (principal, respaldo) == ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
    assert _thinking_config(principal) == _thinking_config(respaldo) == {"thinkingLevel": "minimal"}


@pytest.mark.parametrize("plazo", [2.0, 8.0])
def test_la_lectura_de_google_respeta_el_plazo_configurado(plazo: float) -> None:
    """Un tope oculto de 2,2 s cortaba la llamada aunque el plazo configurado fuera mayor."""
    plazos: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        plazos.append(request.extensions["timeout"])
        return _gemini_json_response(REDACCION)

    _motor(_selector(handler, total_timeout_seconds=plazo)).chat(CONSULTA)
    assert plazos[0]["read"] == plazo


def test_la_redaccion_lleva_la_respuesta_local_de_respaldo() -> None:
    local = _motor(None).chat(CONSULTA)
    reply = _motor(_selector(lambda _: _gemini_json_response(REDACCION))).chat(CONSULTA)
    assert reply.generator == "gemini"
    assert reply.fallback is not None and reply.fallback.fallback is None
    assert reply.fallback.model_dump(mode="json") == local.model_dump(mode="json")


def test_la_cache_se_identifica_y_conserva_el_respaldo() -> None:
    motor = _motor(_selector(lambda _: _gemini_json_response(REDACCION)))
    motor.chat(CONSULTA)
    repetida = motor.chat(CONSULTA)
    assert repetida.generator == "gemini_cache" and repetida.fallback is not None


def test_la_respuesta_local_no_cambia_de_forma() -> None:
    volcado = _motor(None).chat("hola").model_dump(mode="json")
    assert "fallback" not in volcado and "generator" not in volcado


def test_el_contacto_del_prompt_sale_del_conocimiento() -> None:
    enviados: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        enviados.append(json.loads(request.content)["systemInstruction"]["parts"][0]["text"])
        return _gemini_json_response(REDACCION)

    motor = _motor(_selector(handler))
    motor.contact = type(motor.contact)(phone="+51 900 000 000", email="nuevo@ejemplo.pe")
    motor.chat(CONSULTA)
    assert "+51 900 000 000" in enviados[0] and "nuevo@ejemplo.pe" in enviados[0]


def test_el_registro_lleva_identificador_y_motor_sin_texto(caplog) -> None:
    token = "t" * 40
    app = create_app(Settings(service_token=SecretStr(token)))
    cabeceras = {"X-Horus-Service-Token": token, "X-Horus-Request-Id": "a" * 32}
    with caplog.at_level(logging.INFO, logger="horus_ai.api"), TestClient(app) as client:
        assert client.post("/api/v1/chat", json={"message": "hola zzqx"}, headers=cabeceras).status_code == 200
        cabeceras["X-Horus-Request-Id"] = "no valido: zzqx"
        assert client.post("/api/v1/chat", json={"message": "hola"}, headers=cabeceras).status_code == 200
    lineas = [r.getMessage() for r in caplog.records if r.name == "horus_ai.api"]
    assert any("rid=" + "a" * 32 in linea and "motor=local" in linea for linea in lineas)
    assert any("rid=- " in linea for linea in lineas)
    assert not any("zzqx" in linea for linea in lineas)
