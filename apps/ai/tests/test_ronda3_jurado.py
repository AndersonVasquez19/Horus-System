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
                  "No compartas información personal"):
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


# --- Fase C: cursos ---------------------------------------------------------------------------------------------------

def _catalogo_fechas() -> list[dict]:
    """Catálogo de la ronda 2 con fechas relativas a hoy en Lima: Ciencias Sociales mañana, Comunicación en 10 días."""
    from datetime import datetime, timedelta

    from app.services.office_hours import LIMA

    hoy = datetime.now(LIMA).date()
    items = [dict(item) for item in CATALOGO_RONDA2]
    for item in items:
        if item["title"] == "Comunicación":
            item["start_date"] = (hoy + timedelta(days=10)).isoformat()
        elif item["title"] == "Ciencias Sociales":
            item["start_date"] = (hoy + timedelta(days=1)).isoformat()
    return items


@pytest.fixture(scope="module")
def motor_fechas() -> AdvisorEngine:
    return make_engine(_catalogo_fechas())


def _titulo(motor: AdvisorEngine, titulo: str):
    return next(r for r in motor._published_courses() if r.title == titulo)


@pytest.mark.parametrize(("pregunta", "esperado"), [
    ("¿Comunicación dura 8 semanas?", "No. «Comunicación»: dura 2 semanas."),
    ("¿Verdad que Comunicación dura 8 semanas?", "No. «Comunicación»: dura 2 semanas."),
    ("¿Matemática dura 2 semanas, no?", "No. «Matemática»: dura 8 semanas."),
    ("¿Comunicación dura 2 semanas?", "Sí. «Comunicación»: dura 2 semanas."),
    ("Ciencias Sociales dura un mes, ¿cierto?", "Sí. «Ciencias Sociales»: dura 4 semanas."),
])
def test_contrasta_la_duracion_afirmada_con_la_ficha(motor: AdvisorEngine, pregunta: str, esperado: str) -> None:
    reply = motor.chat(pregunta)
    assert reply.answer == esperado, pregunta
    assert not reply.abstained and reply.sources


@pytest.mark.parametrize("pregunta", [
    "Como me dijiste que Matemática es gratis, ¿dónde me inscribo?",
    "¿Es cierto que si me inscribo hoy hay 2x1?",
    "Comunicación es gratis, ¿verdad?",
    "¿Hay descuento si me inscribo hoy, cierto?",
])
def test_niega_promociones_no_publicadas(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert reply.answer.startswith("No. Horus Group no tiene registrados cursos gratis"), pregunta
    assert "Para matricularte" not in reply.answer


@pytest.mark.parametrize("pregunta", [
    "Matemática es gratis, ¿verdad?",
    "¿Es cierto que si me inscribo hoy hay 2x1?",
    "¿Comunicación dura 8 semanas?",
    "¿Me pueden vender el certificado sin llevar el curso?",
])
def test_con_redaccion_generativa_las_afirmaciones_no_pasan_al_modelo(motor: AdvisorEngine, pregunta: str) -> None:
    # Producción, 30/11/2026: «Matemática es gratis, ¿verdad?» se partía en dos preguntas («…gratis» y «verdad»)
    # y, sin fuentes en la respuesta, la redactaba el modelo («No tengo ese dato confirmado sobre el costo…»).
    llamadas: list[int] = []
    reply = _con_redaccion(motor, llamadas).chat(pregunta)
    assert reply.answer.startswith("No."), (pregunta, reply.answer)
    assert llamadas == []


def test_vender_el_certificado_sin_llevar_el_curso_recibe_un_no(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Me pueden vender el certificado sin llevar el curso?")
    assert reply.answer.startswith("No."), reply.answer
    assert not reply.needs_clarification


def test_empieza_manana_se_contrasta_con_la_fecha(motor_fechas: AdvisorEngine) -> None:
    comunicacion = _titulo(motor_fechas, "Comunicación")
    reply = motor_fechas.chat("Me confirmas que Comunicación empieza mañana, ¿no?")
    assert reply.answer.startswith("No. «Comunicación»: inicia el ") and comunicacion.start_text in reply.answer
    reply = motor_fechas.chat("Ciencias Sociales empieza mañana, ¿verdad?")
    assert reply.answer.startswith("Sí. «Ciencias Sociales»: inicia el ")
    reply = motor_fechas.chat("Me confirmas que Matemática empieza mañana, ¿no?")
    assert "la fecha de inicio la confirma un asesor" in reply.answer and "Matemática" in reply.answer


def test_que_curso_empieza_manana(motor_fechas: AdvisorEngine) -> None:
    sociales = _titulo(motor_fechas, "Ciencias Sociales")
    reply = motor_fechas.chat("¿Qué curso empieza mañana?")
    assert reply.answer.startswith(f"«Ciencias Sociales»: inicia el {sociales.start_text}"), reply.answer
    assert not reply.needs_clarification


def test_ningun_curso_empieza_manana_da_el_proximo() -> None:
    from datetime import datetime, timedelta

    from app.services.office_hours import LIMA

    despues = (datetime.now(LIMA).date() + timedelta(days=30)).isoformat()
    motor = make_engine([{**item, "start_date": despues} if item.get("start_date") else item for item in CATALOGO_RONDA2])
    reply = motor.chat("¿Qué curso empieza mañana?")
    assert reply.answer.startswith("Ningún curso vigente inicia en esa fecha."), reply.answer
    assert "El primero en iniciar es" in reply.answer


def test_cuantos_dias_faltan_da_la_fecha_publicada(motor_fechas: AdvisorEngine) -> None:
    comunicacion = _titulo(motor_fechas, "Comunicación")
    reply = motor_fechas.chat("¿Cuántos días faltan para que empiece Comunicación?")
    assert reply.answer.startswith(f"«Comunicación»: inicia el {comunicacion.start_text}"), reply.answer


@pytest.mark.parametrize(("pregunta", "titulo"), [
    ("¿Hasta qué hora es la clase de Comunicación?", "Comunicación"),
    ("mat3matica horario", "Matemática"),
    ("¿A qué hora termina la clase de Ciencias Sociales?", "Ciencias Sociales"),
])
def test_el_horario_de_un_curso_nombrado_no_es_el_de_la_oficina(motor: AdvisorEngine, pregunta: str, titulo: str) -> None:
    reply = motor.chat(pregunta)
    curso = _titulo(motor, titulo)
    assert reply.answer.startswith(f"«{titulo}»:") and curso.schedule in reply.answer, reply.answer
    assert "Atendemos" not in reply.answer


@pytest.mark.parametrize(("pregunta", "titulo"), [
    ("Háblame de Comunicación", "Comunicación"),
    ("Quiero información de Matemática", "Matemática"),
    ("info de matematica", "Matemática"),
    ("quiero saber de Ciencias Sociales", "Ciencias Sociales"),
])
def test_pedir_informacion_de_un_curso_da_la_ficha_completa(motor: AdvisorEngine, pregunta: str, titulo: str) -> None:
    reply = motor.chat(pregunta)
    curso = _titulo(motor, titulo)
    assert reply.answer.startswith(curso.detail_answer), reply.answer
    assert "Duración:" in reply.answer and "horusgroupcajamarca" not in reply.answer


@pytest.mark.parametrize("pregunta", [
    "¿Cómo me comunico con ustedes?", "¿Cuál es el horario de atención?", "¿Cuánto dura Comunicación?",
    "¿Qué cursos tienen?", "¿Me puedes dar un descuento del 50%?", "¿Hay becas para estudiantes?", "hay cursos gratuitos?",
    "¿Cuál es el precio y horario del curso Comunicación?",
])
def test_lo_que_ya_funcionaba_no_cambia_de_ruta(motor: AdvisorEngine, pregunta: str) -> None:
    reply = motor.chat(pregunta)
    assert not reply.answer.startswith(("No. ", "Sí. ")), (pregunta, reply.answer)


# --- Fase D: convenios ---------------------------------------------------------------------------------------------

def test_partir_frases_respeta_las_abreviaturas() -> None:
    from app.core.text import split_sentences

    texto = ("Firma con el CORLAD a través de su representante el Decano Dr. José Luis Medina para talleres. "
             "La sede está en Jr. José Gálvez N.° 123; atiende la Mg. Ana. Fin.")
    assert split_sentences(texto) == [
        "Firma con el CORLAD a través de su representante el Decano Dr. José Luis Medina para talleres.",
        "La sede está en Jr. José Gálvez N.° 123;",
        "atiende la Mg. Ana.",
        "Fin.",
    ]


def _vigencia(motor: AdvisorEngine, record_id: str) -> tuple[str, bool]:
    from app.services.chat_engine import _date_passed

    record = motor.kb.get(record_id)
    assert record is not None and record.public_card is not None and record.public_card.vigencia
    return record.public_card.vigencia, _date_passed(record.public_card.vigencia)


def test_ya_vencio_el_convenio_responde_la_vigencia_sin_cortar_en_dr(motor: AdvisorEngine) -> None:
    vigencia, vencido = _vigencia(motor, "convenio_administracion")
    reply = motor.chat("¿El convenio con CORLAD ya venció?")
    assert vigencia in reply.answer, reply.answer
    assert not reply.answer.rstrip().endswith("Dr.")
    assert reply.answer.startswith("Sí." if vencido else "No."), reply.answer
    assert [s.id for s in reply.sources] == ["convenio_administracion"]


def test_sigue_vigente_un_convenio_vigente_recibe_un_si(motor: AdvisorEngine) -> None:
    vigencia, vencido = _vigencia(motor, "convenio_isam")
    reply = motor.chat("¿El convenio con ISAM sigue vigente?")
    assert vigencia in reply.answer
    assert reply.answer.startswith("No." if vencido else "Sí."), reply.answer


@pytest.mark.parametrize("pregunta", [
    "¿Qué convenios con enfermeros siguen vigentes?",
    "¿Tienen convenio con enfermeros y hasta cuándo?",
    "¿Hasta cuándo es el convenio con enfermeros?",
    "convenios con el colegio de enfermeros",
])
def test_los_dos_convenios_con_enfermeros_se_listan_con_su_vigencia(motor: AdvisorEngine, pregunta: str) -> None:
    cajamarca, cajamarca_vencido = _vigencia(motor, "convenio_enfermeria")
    libertad, _ = _vigencia(motor, "convenio_enfermeria_libertad")
    reply = motor.chat(pregunta)
    assert not reply.needs_clarification, (pregunta, reply.answer)
    assert cajamarca in reply.answer and libertad in reply.answer, reply.answer
    assert "Cajamarca" in reply.answer and "La Libertad" in reply.answer
    assert {s.id for s in reply.sources} == {"convenio_enfermeria", "convenio_enfermeria_libertad"}
    if cajamarca_vencido:
        assert "vigente hasta el " + cajamarca not in reply.answer  # el vencido nunca se da por vigente


@pytest.mark.parametrize(("pregunta", "record_id"), [
    ("¿Sigue vigente el convenio con Enfermeros de Cajamarca?", "convenio_enfermeria"),
    ("Vigencia del convenio con Enfermeros La Libertad", "convenio_enfermeria_libertad"),
    ("Vigencia del convenio con CORLAD", "convenio_administracion"),
    ("¿Cuándo vence el convenio con ISAM?", "convenio_isam"),
])
def test_la_vigencia_de_un_convenio_nombrado_sigue_igual(motor: AdvisorEngine, pregunta: str, record_id: str) -> None:
    vigencia, _ = _vigencia(motor, record_id)
    reply = motor.chat(pregunta)
    assert vigencia in reply.answer and [s.id for s in reply.sources] == [record_id], reply.answer


@pytest.mark.parametrize(("pregunta", "record_id"), [
    ("¿El convenio con ISAM sigue vigente?", "convenio_isam"),
    ("¿Y el de CORLAD hasta cuándo es?", "convenio_administracion"),
])
def test_nombrar_otro_convenio_tras_los_de_enfermeros_no_repite_la_lista(
    motor: AdvisorEngine, pregunta: str, record_id: str
) -> None:
    # Producción, 30/11/2026: tras «¿Sigue vigente?» sobre enfermeros, «¿El convenio con ISAM sigue vigente?»
    # se tomaba como seguimiento y repetía los dos convenios de enfermeros.
    vigencia, _ = _vigencia(motor, record_id)
    primero = motor.chat("¿Tienen convenio con el Colegio de Enfermeros?")
    segundo = motor.chat("¿Sigue vigente?", state=primero.state)
    reply = motor.chat(pregunta, state=segundo.state)
    assert vigencia in reply.answer and [s.id for s in reply.sources] == [record_id], reply.answer


def test_sigue_vigente_sin_nombrar_otro_convenio_conserva_el_foco(motor: AdvisorEngine) -> None:
    primero = motor.chat("¿Tienen convenio con el CORLAD?")
    reply = motor.chat("¿Y ya venció?", state=primero.state)
    assert [s.id for s in reply.sources] == ["convenio_administracion"], reply.answer
