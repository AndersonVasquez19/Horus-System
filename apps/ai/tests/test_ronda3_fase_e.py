"""Ronda 3, fase E (30/11/2026): horario y feriados, varias preguntas, garantía, temas legales, quejas y jerga.

Modo local, sin red. Cada caso sale del informe del jurado.
"""

from __future__ import annotations

from datetime import datetime

import pytest

from app.services.chat_engine import AdvisorEngine
from app.services.office_hours import LIMA, evaluate_office_hours_query, holiday_on
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2

LUNES_30 = datetime(2026, 11, 30, 10, 0, tzinfo=LIMA)  # lunes, en horario de atención


@pytest.fixture(scope="module")
def motor() -> AdvisorEngine:
    return make_engine(CATALOGO_RONDA2)


def _ids(reply) -> list[str]:  # type: ignore[no-untyped-def]
    return [s.id for s in reply.sources]


# --- Horario y feriados ----------------------------------------------------------------------------------------------

@pytest.mark.parametrize("pregunta", ["¿Atienden el 25 de diciembre?", "¿Atienden el 8 de diciembre?",
                                      "abren el 1 de enero?", "¿atienden el 28 de julio?"])
def test_un_feriado_nacional_se_avisa_en_lugar_del_horario_normal(pregunta: str) -> None:
    respuesta = evaluate_office_hours_query(pregunta, now=LUNES_30)
    assert respuesta is not None and respuesta.startswith("Ese día es feriado nacional"), respuesta
    assert "diciembre" not in respuesta and "julio" not in respuesta  # la compuerta exige fechas con evidencia


def test_una_fecha_que_no_es_feriado_se_responde_por_su_dia() -> None:
    martes = evaluate_office_hours_query("¿Atienden el 15 de diciembre?", now=LUNES_30)
    assert martes is not None and martes.startswith("Sí, el martes"), martes
    domingo = evaluate_office_hours_query("¿atienden el 13 de diciembre?", now=LUNES_30)
    assert domingo is not None and domingo.startswith("No, los domingos"), domingo


def test_feriado_de_manana_y_de_hoy() -> None:
    lunes_7 = datetime(2026, 12, 7, 10, 0, tzinfo=LIMA)
    respuesta = evaluate_office_hours_query("¿Atienden mañana?", now=lunes_7)
    assert respuesta is not None and respuesta.startswith("Mañana es feriado nacional"), respuesta
    martes_8 = datetime(2026, 12, 8, 10, 0, tzinfo=LIMA)
    respuesta = evaluate_office_hours_query("¿Hoy atienden?", now=martes_8)
    assert respuesta is not None and respuesta.startswith("Hoy es feriado nacional"), respuesta
    respuesta = evaluate_office_hours_query("¿Están abiertos ahorita?", now=martes_8)
    assert respuesta is not None and respuesta.startswith("Hoy es feriado nacional"), respuesta


def test_feriados_fijos_del_peru() -> None:
    assert holiday_on(datetime(2026, 12, 8).date()) and holiday_on(datetime(2026, 12, 25).date())
    assert holiday_on(datetime(2026, 6, 7).date()) and holiday_on(datetime(2026, 8, 30).date())
    assert not holiday_on(datetime(2026, 12, 15).date())


@pytest.mark.parametrize(("hora", "esperado"), [(10, "No, todavía estamos atendiendo"), (20, "Sí, en este momento estamos cerrados")])
def test_ya_cerraron_responde_al_reves_que_estan_abiertos(hora: int, esperado: str) -> None:
    ahora = datetime(2026, 11, 30, hora, 0, tzinfo=LIMA)
    for pregunta in ("ya cerraron?", "¿Ya cerró la oficina?", "¿están cerrados?"):
        respuesta = evaluate_office_hours_query(pregunta, now=ahora)
        assert respuesta is not None and respuesta.startswith(esperado), (pregunta, respuesta)


def test_atienden_el_sabado_en_la_tarde_aunque_mencione_un_curso() -> None:
    respuesta = evaluate_office_hours_query("ola kiero un curso, atienden el sabado en la tarde?", now=LUNES_30)
    assert respuesta is not None and respuesta.startswith("No, los sábados por la tarde no atendemos"), respuesta


def test_la_hora_de_la_clase_de_un_curso_no_es_el_horario_de_atencion() -> None:
    assert evaluate_office_hours_query("¿A qué hora es la clase del curso el sábado?", now=LUNES_30) is None


def test_y_los_domingos_tras_el_horario_dice_que_no(motor: AdvisorEngine) -> None:
    estado = None
    for pregunta in ("¿Dónde quedan?", "¿y el horario?"):
        estado = motor.chat(pregunta, state=estado).state
    reply = motor.chat("¿y los domingos?", state=estado)
    assert reply.answer.startswith("No, los domingos no atendemos"), reply.answer
    assert _ids(reply) == ["horario_atencion"]


# --- Varias preguntas en un mensaje ----------------------------------------------------------------------------------

def test_donde_quedan_y_a_que_hora_atienden_da_la_direccion_y_el_horario(motor: AdvisorEngine) -> None:
    for pregunta in ("¿Dónde quedan y a qué hora atienden?", "¿Dónde están y a qué hora abren?"):
        reply = motor.chat(pregunta)
        assert _ids(reply) == ["ubicacion_sede", "horario_atencion"], (pregunta, reply.answer)
        assert "Silva Santisteban" in reply.answer and "lunes a viernes" in reply.answer


def test_horario_direccion_y_pago_en_una_lista(motor: AdvisorEngine) -> None:
    reply = motor.chat("Quiero saber el horario de atención, la dirección y cómo pagar")
    assert _ids(reply) == ["horario_atencion", "ubicacion_sede", "faq_medios_pago"], reply.answer


def test_tienen_sede_en_otra_ciudad_recibe_un_no(motor: AdvisorEngine) -> None:
    for pregunta in ("¿Tienen sede en Lima?", "¿tienen local en Trujillo?"):
        reply = motor.chat(pregunta)
        assert reply.answer.startswith("No. La sede está en Jr. Silva Santisteban"), (pregunta, reply.answer)
    assert not motor.chat("¿Tienen sede en Cajamarca?").answer.startswith("No.")


# --- Servicios que sí ofrecen ----------------------------------------------------------------------------------------

@pytest.mark.parametrize("pregunta", ["se me malogró el equipo que les compré", "El equipo que compré no funciona",
                                      "mi laptop que les compré tiene una falla"])
def test_un_equipo_malogrado_recibe_la_garantia(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert _ids(reply) == ["politica_garantia_equipos"], (pregunta, reply.answer)
    assert "no ofrecemos" not in reply.answer


@pytest.mark.parametrize("pregunta", ["Quiero demandar a alguien, ¿qué hago?", "necesito un abogado para una demanda",
                                      "quiero denunciar a mi arrendador"])
def test_una_demanda_recibe_el_asesoramiento_legal(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert _ids(reply) == ["asesoramiento_legal"], (pregunta, reply.answer)


@pytest.mark.parametrize("pregunta", ["Son unos estafadores, me robaron mi plata", "me estafaron con el curso"])
def test_una_queja_fuerte_recibe_el_libro_de_reclamaciones(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert "libro_reclamaciones" in _ids(reply), (pregunta, reply.answer)


# --- Jerga y frases comunes ------------------------------------------------------------------------------------------

@pytest.mark.parametrize("pregunta", ["q cursos ai", "ke cursos ay?", "Mi hija quiere un curso", "mi hijo quiere estudiar algo"])
def test_jerga_y_familiares_reciben_los_cursos(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert "cat_listado_formacion" in _ids(reply) or len(reply.recommendations) >= 2, (pregunta, reply.answer)
    assert "No encontré" not in reply.answer


def test_tienen_insta_da_las_redes(motor: AdvisorEngine) -> None:
    reply = motor.chat("tienen insta?")
    assert _ids(reply) == ["redes_sociales"] and "Instagram" in reply.answer, reply.answer


def test_el_envio_a_trujillo_no_ofrece_el_convenio_de_la_libertad(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Cuánto cuesta el envío del certificado a Trujillo?")
    assert "La Libertad" not in reply.answer and "convenio_enfermeria_libertad" not in _ids(reply), reply.answer


def test_estresado_recibe_orientacion_amable_sin_una_ficha(motor: AdvisorEngine) -> None:
    reply = motor.chat("Estoy muy estresado y no sé qué estudiar")
    assert reply.needs_clarification and not reply.sources, reply.answer
    assert "Duración:" not in reply.answer and "Atendemos" not in reply.answer


@pytest.mark.parametrize(("pregunta", "ahora"), [
    ("¿Atienden los domingos?", LUNES_30),
    ("¿atienden el 13 de diciembre?", LUNES_30),
    ("¿Atienden mañana?", datetime(2026, 12, 5, 10, 0, tzinfo=LIMA)),
    ("¿Hoy atienden?", datetime(2026, 12, 6, 10, 0, tzinfo=LIMA)),
])
def test_si_la_respuesta_ya_habla_del_domingo_no_lo_repite(pregunta: str, ahora: datetime) -> None:
    respuesta = evaluate_office_hours_query(pregunta, now=ahora)
    assert respuesta is not None and respuesta.startswith("No,") and "domingo" in respuesta.split(".")[0], respuesta
    assert "(los domingos no atendemos)" not in respuesta
    assert "lunes a viernes" in respuesta


def test_las_demas_respuestas_conservan_el_aviso_del_domingo() -> None:
    respuesta = evaluate_office_hours_query("¿Atienden el sábado?", now=LUNES_30)
    assert respuesta is not None and "(los domingos no atendemos)" in respuesta


def test_sin_el_aviso_del_domingo_no_queda_un_punto_doble() -> None:
    respuesta = evaluate_office_hours_query("¿Atienden los domingos?", now=LUNES_30)
    assert respuesta is not None and respuesta.endswith("a 1:00 p. m.") and ".." not in respuesta, respuesta
