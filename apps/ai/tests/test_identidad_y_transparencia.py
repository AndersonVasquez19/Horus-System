"""El asistente se presenta según lo que realmente usa: con o sin redacción generativa de Google."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app
from app.services import conversation_glue as glue
from app.services.chat_engine import AdvisorEngine
from app.services.gemini import GeminiSelector

PREGUNTAS = ["¿Eres una IA?", "¿Usas ChatGPT?", "¿Usas Gemini?", "¿Qué modelo usas?"]


def _selector(llamadas: list[int], *, grounded: bool) -> GeminiSelector:
    def handler(_request: httpx.Request) -> httpx.Response:
        llamadas.append(1)
        return httpx.Response(500)

    return GeminiSelector(SecretStr("x" * 20), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=grounded)


@pytest.mark.parametrize("pregunta", PREGUNTAS)
def test_sin_redaccion_generativa_no_menciona_a_google(kb, pregunta: str) -> None:
    for motor in (AdvisorEngine(kb), AdvisorEngine(kb, gemini=_selector([], grounded=False))):
        respuesta = motor.chat(pregunta).answer
        assert respuesta == glue.IDENTITY_REPLY
        assert "Gemini" not in respuesta and "Google" not in respuesta


@pytest.mark.parametrize("pregunta", PREGUNTAS)
def test_con_redaccion_generativa_lo_dice_con_sus_limites(kb, pregunta: str) -> None:
    llamadas: list[int] = []
    respuesta = AdvisorEngine(kb, gemini=_selector(llamadas, grounded=True)).chat(pregunta).answer
    assert respuesta == glue.IDENTITY_REPLY_GENERATIVE
    for frase in ("programa automático", "ChatGPT", "inteligencia artificial", "puedo cometer errores", "No compartas datos personales"):
        assert frase in respuesta
    assert "Gemini" not in respuesta and "Google" not in respuesta  # el proveedor no se nombra en el chat (29/11/2026)
    assert llamadas == []  # la propia presentación nunca se redacta con el modelo


@pytest.mark.parametrize("texto", [glue.IDENTITY_REPLY, glue.IDENTITY_REPLY_GENERATIVE])
def test_ninguna_presentacion_promete_que_no_hay_errores(texto: str) -> None:
    for promesa in ("No uso un modelo que invente", "únicamente", "no puede inventar"):
        assert promesa not in texto


def test_laravel_valida_las_dos_presentaciones_exactas() -> None:
    """HorusAdvisorTest las pasa por la compuerta: aquí se comprueba que sean las del motor."""
    prueba = (Path(__file__).parents[2] / "api" / "tests" / "Feature" / "HorusAdvisorTest.php").read_text(
        encoding="utf-8"
    )
    assert glue.IDENTITY_REPLY in prueba and glue.IDENTITY_REPLY_GENERATIVE in prueba


@pytest.mark.parametrize(
    ("ajustes", "esperado"),
    [
        ({}, "none"),
        ({"gemini_api_key": SecretStr("x" * 20)}, "gemini-3.1-flash-lite"),
        ({"gemini_api_key": SecretStr("x" * 20), "gemini_grounded_enabled": False}, "none"),
    ],
)
def test_info_declara_el_modelo_que_redacta(ajustes: dict, esperado: str) -> None:
    token = "t" * 40
    base = {"service_token": SecretStr(token), "gemini_api_key": None, "gemini_model": "gemini-3.1-flash-lite",
            "gemini_grounded_enabled": True}
    app = create_app(Settings(**{**base, **ajustes}))
    with TestClient(app) as client:
        cuerpo = client.get("/api/v1/info", headers={"X-Horus-Service-Token": token}).json()
    assert cuerpo["generative_model"] == esperado
    assert "Sin modelos generativos" not in app.description
