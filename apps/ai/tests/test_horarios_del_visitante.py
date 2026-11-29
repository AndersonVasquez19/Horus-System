"""Respuesta local cuando el visitante habla de días: los que no puede no son su disponibilidad.

Catálogo de prueba: publicacion_7 es virtual (sábados de 9 a 12), publicacion_8 es presencial (lunes de 6 a 8 pm) y
publicacion_9 es presencial, de 2 a 5 pm, sin días publicados.
"""

from __future__ import annotations

import json

import pytest

from app.services import conversation_glue as glue
from app.services.chat_engine import AdvisorEngine
from scripts.medir_oraciones import CATALOGO, motor
from tests.test_phase_c import make_engine

OFIMATICA = "cat_curso_publicacion_7"
REDES = "cat_curso_publicacion_8"


@pytest.fixture(scope="module")
def engine() -> AdvisorEngine:
    return motor()


def _recomendados(engine: AdvisorEngine, texto: str) -> list[str]:
    return [r.id for r in engine.chat(texto).recommendations]


@pytest.mark.parametrize(
    "texto",
    [
        "No puedo los lunes, ¿qué curso me recomiendas?",
        "¿Y qué otra opción me recomiendas si los lunes no puedo?",
        "Trabajo de lunes a viernes, ¿qué curso me recomiendas?",
        "¿Y hay otra opción para mí que trabajo de lunes a viernes?",
        "Soy de Bambamarca, trabajo de lunes a viernes y quiero estudiar algo sin viajar, ¿qué opción me queda?",
        "Hola, soy de Bambamarca y trabajo de lunes a viernes, quisiera saber si puedo llevar algún curso de forma "
        "virtual porque me queda lejos ir a Cajamarca",
        "Trabajo de lunes a viernes y solo puedo los sábados, ¿qué curso me recomiendas?",
    ],
)
def test_los_dias_ocupados_no_se_recomiendan(engine: AdvisorEngine, texto: str) -> None:
    assert _recomendados(engine, texto) == [OFIMATICA]


@pytest.mark.parametrize(
    ("conversacion", "pregunta"),
    [
        ("Dame detalles del curso de Redes para principiantes", "¿Y qué otra opción me recomiendas si los lunes no puedo?"),
        ("¿Cuál es el horario del curso de Comunicacion?", "¿Y hay otra opción para mí que trabajo de lunes a viernes?"),
    ],
)
def test_en_conversacion_tampoco(engine: AdvisorEngine, conversacion: str, pregunta: str) -> None:
    estado = engine.chat(conversacion).state
    assert [r.id for r in engine.chat(pregunta, [], estado).recommendations] == [OFIMATICA]


@pytest.mark.parametrize(
    "texto",
    [
        "Solo puedo los lunes, ¿qué curso me recomiendas?",
        "Trabajo todo el día y solo puedo asistir lunes en la noche, ¿qué curso encaja conmigo?",
    ],
)
def test_los_dias_disponibles_siguen_funcionando(engine: AdvisorEngine, texto: str) -> None:
    assert _recomendados(engine, texto) == [REDES]


def test_no_se_ofrece_otra_modalidad_que_la_pedida(engine: AdvisorEngine) -> None:
    assert REDES not in _recomendados(engine, "Quiero un curso virtual para los lunes, ¿cuál me recomiendas?")


def test_una_opcion_de_pago_no_se_toma_como_curso(engine: AdvisorEngine) -> None:
    assert _recomendados(engine, "¿Hay otra opción de pago si voy el sábado?") == []


@pytest.mark.parametrize(
    ("texto", "disponibles", "ocupados"),
    [
        ("no puedo los lunes", set(), {"lunes"}),
        ("los martes y jueves no puedo", set(), {"martes", "jueves"}),
        ("trabajo de lunes a viernes", set(), {"lunes", "martes", "miercoles", "jueves", "viernes"}),
        ("trabajo los sábados y puedo los lunes", {"lunes"}, {"sabado"}),
        ("solo puedo los sábados", {"sabado"}, set()),
        ("trabajo como secretaria y puedo el viernes", {"viernes"}, set()),
    ],
)
def test_se_separan_los_dias_disponibles_de_los_ocupados(texto: str, disponibles: set, ocupados: set) -> None:
    assert glue.extract_schedule_preferences(texto)[0] == disponibles
    assert glue.extract_unavailable_days(texto) == ocupados


SIN_DIAS = "Los horarios de los cursos vigentes no detallan qué días de la semana se dictan"


@pytest.fixture(scope="module")
def engine_sin_dias() -> AdvisorEngine:
    """Como en producción (29/11): las fichas publican las horas, pero no los días."""
    items = json.loads(CATALOGO.read_text(encoding="utf-8"))["items"]
    horas = iter(["2:00 p. m. a 5:00 p. m.", "2:00 p. m. a 6:00 p. m.", "1:00 p. m. a 6:00 p. m."])
    return make_engine([{**item, "schedule_text": next(horas)} for item in items])


@pytest.mark.parametrize(
    "texto",
    [
        "No puedo los lunes, ¿qué curso me recomiendas?",
        "Trabajo de lunes a viernes, ¿qué curso me recomiendas?",
        "Solo puedo los lunes, ¿qué curso me recomiendas?",
    ],
)
def test_sin_dias_publicados_no_se_afirma_que_ninguno_coincide(engine_sin_dias: AdvisorEngine, texto: str) -> None:
    reply = engine_sin_dias.chat(texto)
    assert reply.answer.startswith(SIN_DIAS)
    assert "Ninguno de los cursos" not in reply.answer
    assert reply.recommendations == []
