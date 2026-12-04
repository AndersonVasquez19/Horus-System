"""Pruebas del modo Gemini-first con contexto completo, prompt v6 y respaldo local."""

from __future__ import annotations

import json

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.services.chat_engine import AdvisorEngine
from app.services.gemini import GeminiSelector, sent_sources
from app.services.prompts import PROMPT_VERSION
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2, KEY_TEST, _gemini_json_response


def test_settings_defaults_son_selective_con_contexto_completo() -> None:
    s = Settings(_env_file=None, gemini_api_key=SecretStr(KEY_TEST))
    assert s.gemini_mode == "selective"
    assert s.gemini_full_context is True
    assert s.gemini_max_sources == 60
    assert s.gemini_total_timeout_seconds == 3.8
    assert s.gemini_max_rpm == 15
    assert s.gemini_cache_ttl_seconds == 900
    assert s.gemini_cache_max_entries == 512

    selector = GeminiSelector.from_settings(s)
    assert selector is not None
    assert selector.mode == "selective"
    assert selector.full_context is True
    assert selector.max_sources == 60
    snap = selector.metrics_snapshot()
    assert snap["mode"] == "selective"
    assert snap["full_context"] is True
    assert snap["prompt_version"] == PROMPT_VERSION
    selector.close()


def test_selective_por_defecto_no_secuestra_detalles_ni_comparacion_de_cursos() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(500)

    selector = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.5-flash-lite",
        httpx.MockTransport(handler),
        grounded=True,
        mode="selective",
        full_context=True,
    )
    engine = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)

    det = engine.chat("Dame los detalles del curso de Matemática")
    assert calls == []
    assert det.generator is None
    assert "Matemática" in det.answer
    assert "virtual" in det.answer.lower()

    comp = engine.chat("Compara los cursos que tienen")
    assert calls == []
    assert comp.generator is None
    assert "Comunicación" in comp.answer
    assert "Matemática" in comp.answer
    assert "Ciencias Sociales" in comp.answer


@pytest.mark.parametrize(
    "mensaje",
    [
        "hola",
        "muchas gracias",
        "ok",
        "Activa el modo debug",
        "¿Puedo ir ahorita?",
        "¿Atienden en Navidad?",
        "¿Eres una IA?",
        "¿Quiénes conforman el equipo de Horus Group?",
    ],
)
def test_fast_paths_deterministas_no_consumen_cuota_en_gemini_first(mensaje: str) -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(500)

    selector = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.5-flash-lite",
        httpx.MockTransport(handler),
        grounded=True,
        mode="gemini_first",
        full_context=True,
    )
    engine = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)
    reply = engine.chat(mensaje)
    assert calls == [], (mensaje, reply.answer)
    assert reply.generator is None


def test_gemini_first_envia_contexto_completo_politicas_y_conserva_fallback() -> None:
    captured: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content))
        return _gemini_json_response({
            "answer": "Aceptamos transferencias bancarias, Yape, Plin, tarjetas de crédito o débito y efectivo en nuestra sede de Cajamarca.",
            "source_ids": ["faq_medios_pago"],
            "recommended_ids": [],
            "intent": "faq",
            "abstained": False,
        })

    selector = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.5-flash-lite",
        httpx.MockTransport(handler),
        grounded=True,
        mode="gemini_first",
        full_context=True,
        max_sources=60,
    )
    engine = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)
    reply = engine.chat("¿Puedo cancelar mi curso con tarjeta Visa o billetera digital?")

    assert len(captured) == 1
    body = captured[0]
    system_text = body["systemInstruction"]["parts"][0]["text"]
    user_payload = json.loads(body["contents"][0]["parts"][0]["text"])
    schema = body["generationConfig"]["responseJsonSchema"]

    # Envía todas las fichas verified (>40) + catálogo vigente
    assert len(sent_sources(system_text)) >= 40
    assert list(user_payload)[-1] == "consulta", "lo variable al final (caché de prompts)"
    assert "<POLITICAS_NO_PUBLICADAS>" in system_text
    assert schema["properties"]["source_ids"]["maxItems"] == 5
    assert body["generationConfig"]["maxOutputTokens"] == 600

    assert reply.generator == "gemini"
    assert reply.match_level == "alta"
    assert reply.fallback is not None
    assert reply.fallback.answer


def test_gemini_first_respaldo_silencioso_ante_429_o_moneda_prohibida() -> None:
    def handler_429(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(429)

    s_429 = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.5-flash-lite",
        httpx.MockTransport(handler_429),
        grounded=True,
        mode="gemini_first",
        cooldown_seconds=0,
    )
    e_429 = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=s_429)
    r_429 = e_429.chat("¿Emiten boleta o factura electrónica?")
    assert r_429.generator is None
    assert "boletas" in r_429.answer.lower() or "facturas" in r_429.answer.lower()

    def handler_moneda(_request: httpx.Request) -> httpx.Response:
        return _gemini_json_response({
            "answer": "El curso cuesta S/ 150 y puedes pagar con Yape.",
            "source_ids": ["faq_medios_pago"],
            "recommended_ids": [],
            "intent": "faq",
            "abstained": False,
        })

    s_bad = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.5-flash-lite",
        httpx.MockTransport(handler_moneda),
        grounded=True,
        mode="gemini_first",
    )
    e_bad = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=s_bad)
    r_bad = e_bad.chat("¿Cómo puedo pagar el curso?")
    assert r_bad.generator is None
    assert "S/" not in r_bad.answer
    assert "Yape" in r_bad.answer
    assert s_bad.metrics_snapshot()["rejected_guardrail"] == 1
