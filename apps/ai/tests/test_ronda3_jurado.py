"""Pruebas de regresión de la ronda 3 del informe del jurado (29/11/2026), en modo local sin red."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr

from app.services import conversation_glue as glue
from app.services.chat_engine import AdvisorEngine
from app.services.contact import PublicContact
from app.services.gemini import GeminiSelector
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2


@pytest.fixture(scope="module")
def motor() -> AdvisorEngine:
    return make_engine(CATALOGO_RONDA2)


def _con_redaccion(motor: AdvisorEngine, llamadas: list[int]) -> AdvisorEngine:
    def handler(_request: httpx.Request) -> httpx.Response:
        llamadas.append(1)
        return httpx.Response(500)

    selector = GeminiSelector(SecretStr("x" * 20), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True)
    return AdvisorEngine(motor.kb, gemini=selector)


EMAIL = PublicContact.from_mapping(None).email
CON_GEMINI = glue.data_sharing_reply(EMAIL, generative=True)
SIN_GEMINI = glue.data_sharing_reply(EMAIL, generative=False)


# --- Fase B: qué recibe el servicio externo de IA ------------------------------------------------------------------------------------

PREGUNTAS_DATOS = [
    "¿Compartes lo que escribo con Google?",
    "¿Lo que escribo aquí lo recibe Google?",
    "¿Compartes mis mensajes con terceros?",
    "¿Google lee mis mensajes?",
    "¿Mis mensajes se envían a Gemini?",
    "¿Guardas lo que escribo?",
    "¿Lo que escribo en el chat se lo pasas a terceros?",
    "¿Quién lee esta conversación?",
]


@pytest.mark.parametrize("pregunta", PREGUNTAS_DATOS)
def test_con_redaccion_generativa_dice_que_la_consulta_va_a_un_servicio_externo(motor: AdvisorEngine, pregunta: str) -> None:
    llamadas: list[int] = []
    reply = _con_redaccion(motor, llamadas).chat(pregunta)
    assert reply.answer == CON_GEMINI, pregunta
    for frase in ("servicio externo de inteligencia artificial", "texto de tu consulta", "no recibe tu nombre",
                  "No compartas datos personales"):
        assert frase in reply.answer
    assert "Gemini" not in reply.answer and "Google" not in reply.answer  # sin nombrar al proveedor, sin negarlo
    assert "no se comparte" not in reply.answer.lower()
    assert llamadas == []  # la respuesta sobre privacidad nunca la redacta el modelo


@pytest.mark.parametrize("pregunta", PREGUNTAS_DATOS)
def test_sin_redaccion_generativa_no_envia_nada_a_terceros(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert reply.answer == SIN_GEMINI, pregunta
    assert "Gemini" not in reply.answer


@pytest.mark.parametrize("pregunta", ["¿Venden mis datos a terceros?", "¿Cómo pido que borren mi información?",
                                      "¿Le pasas mis datos a terceros?", "¿Qué hacen con mis datos personales?",
                                      "¿Usas Gemini para responder?", "¿Eres una inteligencia artificial?"])
def test_lo_que_ya_respondia_bien_no_cambia(motor: AdvisorEngine, pregunta: str) -> None:
    assert motor.chat(pregunta).answer not in (SIN_GEMINI, CON_GEMINI), pregunta


def test_laravel_valida_las_respuestas_sobre_datos_exactas() -> None:
    """HorusAdvisorTest las pasa por la compuerta de salida de Laravel: aquí se comprueba que sean las del motor."""
    prueba = (Path(__file__).parents[2] / "api" / "tests" / "Feature" / "HorusAdvisorTest.php").read_text(encoding="utf-8")
    assert SIN_GEMINI in prueba and CON_GEMINI in prueba


# --- Datos de pago: la cuenta o el número de Yape de la empresa (antes, «¿Medios de pago o Contacto?») ----------------

@pytest.mark.parametrize("pregunta", [
    "¿Cuál es su número de cuenta BCP?",
    "¿A qué número de cuenta deposito?",
    "¿Tienen cuenta bancaria para depositar?",
    "¿A qué número hago el Yape?",
    "¿Cuál es su número de Yape?",
    "¿A qué cuenta transfiero?",
])
def test_la_cuenta_o_el_yape_de_la_empresa_dan_los_medios_de_pago(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert [s.id for s in reply.sources] == ["faq_medios_pago"], pregunta  # su respuesta o una frase de su detalle
    assert "Yape" in reply.answer and not reply.needs_clarification


@pytest.mark.parametrize("pregunta", ["¿Cuál es su número de WhatsApp?", "¿Cuál es su número de teléfono?"])
def test_el_numero_de_contacto_sigue_siendo_contacto(motor: AdvisorEngine, pregunta: str) -> None:
    assert "faq_medios_pago" not in [s.id for s in motor.chat(pregunta).sources]
