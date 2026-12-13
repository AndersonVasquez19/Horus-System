"""Regresiones de la auditoría del chatbot del 13/12/2026 (errores E1 a E8). No dependen de la fecha del día."""

from __future__ import annotations

import copy
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

from app.schemas.chat import ConversationState
from app.services import chat_engine
from app.services.chat_engine import LIMA, AdvisorEngine
from app.services.knowledge import KnowledgeBase
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2


@pytest.fixture(scope="module")
def motor() -> AdvisorEngine:
    return make_engine(CATALOGO_RONDA2)


# --- E1: un convenio vencido nunca se presenta como vigente ---


@pytest.mark.parametrize(("pregunta", "prefijo"), [
    ("¿El convenio con CORLAD ya venció?", "Sí. "),
    ("¿El convenio con CORLAD sigue vigente?", "No. "),
    ("Vigencia del convenio con CORLAD", ""),
    ("¿Hasta cuándo es el convenio con ISAM?", ""),
])
def test_convenio_vencido_no_se_afirma_vigente(
    engine: AdvisorEngine, monkeypatch: pytest.MonkeyPatch, pregunta: str, prefijo: str
) -> None:
    monkeypatch.setattr(chat_engine, "_date_passed", lambda _text: True)
    respuesta = engine.chat(pregunta).answer
    assert respuesta.startswith(prefijo), respuesta
    assert "su vigencia fue hasta el" in respuesta, respuesta
    assert "está vigente" not in respuesta, respuesta


def test_el_detalle_de_un_convenio_no_afirma_vigencia_que_caduca(kb: KnowledgeBase) -> None:
    for record in kb.records:
        assert "está vigente hasta" not in (record.detail_answer or ""), record.id


def test_el_listado_de_convenios_publica_la_vigencia_de_cada_uno(kb: KnowledgeBase) -> None:
    listado = kb.get("convenios_resumen")
    assert listado is not None
    for card in (r.public_card for r in kb.records if r.public_card is not None):
        assert card.vigencia in listado.answer


def test_preguntar_por_convenios_vigentes_responde_el_listado(engine: AdvisorEngine) -> None:
    respuesta = engine.chat("¿Qué convenios tienen vigentes?")
    assert [s.id for s in respuesta.sources] == ["convenios_resumen"], respuesta.answer


# --- E2: varias preguntas en un mensaje ---


def test_dato_del_curso_y_medios_de_pago_se_responden_juntos(motor: AdvisorEngine) -> None:
    respuesta = motor.chat("Soy estudiante: ¿cuánto dura mate, es virtual y cómo pago?")
    assert "8 semanas" in respuesta.answer and "Yape" in respuesta.answer, respuesta.answer
    assert "faq_medios_pago" in [s.id for s in respuesta.sources]


def test_un_dato_del_curso_sin_publicar_no_hace_perder_el_pago() -> None:
    curso = {
        "stable_id": "curso:publicacion-3", "type": "curso", "publication_status": "vigente",
        "title": "Marketing digital para emprendedores", "summary": "Estrategias para vender en redes sociales.",
        "details": "Modalidad: hibrido.", "modalities": [], "schedule_text": "Mar-Jue, 19:00-21:00",
        "duration_text": None, "start_date": None, "certification_text": None, "url_path": "/educacion/cursos",
        "updated_at": "2026-11-20T15:51:20+00:00", "valid_from": None, "valid_until": None,
    }
    respuesta = make_engine([curso]).chat("¿Cuánto dura marketing digital, es virtual y cómo pago?")
    assert "la duración la confirma un asesor" in respuesta.answer, respuesta.answer
    assert "Yape" in respuesta.answer, respuesta.answer
    assert len(respuesta.answer.split("\n\n")) <= 3, respuesta.answer


def test_precio_y_ubicacion_no_pierde_el_precio(engine: AdvisorEngine) -> None:
    respuesta = engine.chat("¿Cuánto cuesta el curso y dónde están ubicados?")
    assert "Silva Santisteban" in respuesta.answer, respuesta.answer
    assert "precio" in respuesta.answer.lower(), respuesta.answer


# --- Intérprete: Laravel descarta todo el estado si el foco es una ficha «dato no publicado» ---


def test_una_ficha_no_publicada_no_queda_como_foco() -> None:
    motor = make_engine(CATALOGO_RONDA2)
    motor.gemini = SimpleNamespace(
        interpreter_enabled=True, interpreter_timeout_seconds=1.0,
        interpret=lambda *_a, **_k: SimpleNamespace(out_of_scope=False, record_id="no_disponible_precios"),
    )
    previa = motor._clarify([])
    previa.state = ConversationState(focus_ids=[], quote=True)
    salida, _ = motor._interpreted("Necesito saber si me alcanza el presupuesto", previa, None, clarification=True)
    assert salida.interpreted == "cambio", salida.answer
    assert salida.state is not None and salida.state.focus_ids == []


# --- E6: «¿qué curso empieza mañana?» sin inicios futuros ---


def test_sin_inicios_futuros_no_pide_aclaracion() -> None:
    ayer = (datetime.now(LIMA).date() - timedelta(days=1)).isoformat()
    catalogo = copy.deepcopy(CATALOGO_RONDA2)
    for item in catalogo:
        if item.get("start_date"):
            item["start_date"] = ayer
    respuesta = make_engine(catalogo).chat("¿Qué curso empieza mañana?")
    assert not respuesta.needs_clarification, respuesta.answer
    assert respuesta.answer.startswith("Ningún curso vigente inicia en esa fecha."), respuesta.answer


# --- E8: puntuación ---


def test_la_linea_de_horario_no_duplica_el_punto(motor: AdvisorEngine) -> None:
    for pregunta in ("¿Cuál es el horario de Matemática?", "¿Qué curso empieza el 1?"):
        assert ".." not in motor.chat(pregunta).answer.replace("...", "")
