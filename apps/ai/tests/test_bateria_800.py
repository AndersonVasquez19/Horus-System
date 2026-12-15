"""Fallos hallados con 800 preguntas nuevas (13/12/2026): frases cortas, seguimientos y recomendaciones."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from tests.test_phase_c import make_engine

CATALOGO = Path(__file__).resolve().parents[2] / "api" / "tests" / "Fixtures" / "chat-jurado-catalogo.json"
OFIMATICA, REDES, COMUNICACION = (f"cat_curso_publicacion_{n}" for n in (7, 8, 9))


def conversar(*turnos: str):  # noqa: ANN201
    engine = make_engine(json.loads(CATALOGO.read_text(encoding="utf-8"))["items"])
    estado = None
    reply = None
    for turno in turnos:
        reply = engine.chat(turno, [], estado)
        estado = reply.state
    return reply


def fuentes(reply) -> set[str]:  # noqa: ANN001
    return {s.id for s in reply.sources}


@pytest.mark.parametrize(
    ("turnos", "esperadas", "ausentes"),
    [
        # Listar por modalidad.
        (("cual es virtual",), {OFIMATICA}, {REDES}),
        (("cual es presencial",), {REDES, COMUNICACION}, {OFIMATICA}),
        (("muestrame los cursos virtuales",), {OFIMATICA}, {REDES}),
        (("que cursos tienen", "cuales son virtuales", "y presenciales"), {REDES, COMUNICACION}, {OFIMATICA}),
        # Con un curso en foco, el horario y la fecha son los del curso, no los de la oficina.
        (("quiero aprender a hablar en publico", "horario?"), {COMUNICACION}, {"horario_atencion"}),
        (("me interesa ofimatica", "cuando puedo empezar"), {OFIMATICA}, {"horario_atencion"}),
        (("curso de redes", "que dias"), {REDES}, {"horario_atencion"}),
        (("curso de redes", "empieza cuando"), {REDES}, {"horario_atencion"}),
        (("que me recomiendas", "los sabados"), {OFIMATICA}, {"horario_atencion"}),
        # «redes» es el curso, no las redes sociales.
        (("curso redes",), {REDES}, {"redes_sociales"}),
        # Turnos: son de los cursos.
        (("tienen cursos de noche",), {REDES}, set()),
        # Formalidad, no reclamo.
        (("no sera estafa?",), {"empresa_ruc_formalidad"}, {"libro_reclamaciones"}),
        # Seguimientos tras una ficha institucional.
        (("quiero reclamar", "donde"), {"libro_reclamaciones"}, {"ubicacion_sede"}),
        (("quiero reclamar", "cuanto demoran"), {"libro_reclamaciones"}, {"ubicacion_sede"}),
        # Grupos de una empresa.
        (("somos 10 trabajadores",), {"convenios_propuesta_inhouse"}, set()),
    ],
)
def test_cita_la_ficha_correcta(turnos: tuple[str, ...], esperadas: set[str], ausentes: set[str]) -> None:
    reply = conversar(*turnos)
    assert esperadas <= fuentes(reply), reply.answer
    assert not ausentes & fuentes(reply), reply.answer


@pytest.mark.parametrize("turnos", [("que cursos tienen", "el mas corto"), ("cursos", "cual es el mas corto")])
def test_el_mas_corto_dice_cual_es(turnos: tuple[str, ...]) -> None:
    assert "El curso más corto es «Comunicacion»" in conversar(*turnos).answer


def test_un_limite_de_duracion_filtra_los_cursos() -> None:
    reply = conversar("quiero un curso que termine en menos de un mes")
    assert {COMUNICACION, REDES} <= fuentes(reply) and OFIMATICA not in fuentes(reply), reply.answer


@pytest.mark.parametrize(
    "mensaje", ["valor del curso", "cuanto la matricula", "cuanto tengo que pagar", "cuanto se paga"]
)
def test_preguntar_el_monto_no_responde_con_certificados(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.abstained and "certificados_entrega_validez" not in fuentes(reply), reply.answer
    assert "precio" in reply.answer.lower()


@pytest.mark.parametrize("mensaje", ["rebaja para dos personas?", "2x1?"])
def test_rebajas_responden_sobre_promociones(mensaje: str) -> None:
    assert "promociones" in conversar(mensaje).answer.lower()


@pytest.mark.parametrize(
    "mensaje",
    ["algo para mejorar mi curriculum", "que me sugieres para conseguir empleo", "que estan dictando"],
)
def test_estudiar_no_es_pedir_trabajo(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert "convocatorias laborales" not in reply.answer, reply.answer


def test_quien_dicta_un_curso_no_es_bolsa_de_trabajo() -> None:
    assert "convocatorias laborales" not in conversar("curso de comunicacion", "quien lo dicta").answer


@pytest.mark.parametrize("mensaje", ["quiero trabajar con ustedes", "a donde envio mi cv", "buscan docentes?"])
def test_pedir_trabajo_sigue_respondiendo_que_no_hay_convocatorias(mensaje: str) -> None:
    assert "convocatorias laborales" in conversar(mensaje).answer


@pytest.mark.parametrize("mensaje", ["que haces", "help", "interesado"])
def test_un_mensaje_sin_tema_invita_a_contar_la_consulta(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert not reply.sources and "puedo ayudarte" in reply.answer.lower(), reply.answer


@pytest.mark.parametrize(
    "mensaje",
    ["cual es el mas facil", "ayudame a elegir", "dime uno nomas, el que tu quieras", "Quiero mejorar mi currículum",
     "que me sugieres para conseguir empleo"],
)
def test_pedir_ayuda_para_elegir_ofrece_los_cursos(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.intent == "course_recommendation", reply.answer


def test_suena_bien_es_un_asentimiento() -> None:
    reply = conversar("curso de comunicacion", "suena bien")
    assert reply.intent == "acknowledgement", reply.answer


def test_ir_o_por_internet_pregunta_por_la_modalidad() -> None:
    assert "cursos_modalidades" in fuentes(conversar("tengo que ir o es por internet"))


def test_quiero_entrar_explica_la_matricula() -> None:
    assert "proceso_matricula_pasos" in fuentes(conversar("quiero entrar"))


@pytest.mark.parametrize(
    ("mensaje", "ficha"),
    [
        ("algun curso para hacer cuadros en la computadora", OFIMATICA),
        ("tengo que armar planillas, hay algo que me ayude?", OFIMATICA),
        ("para hacer graficos de ventas que estudio", OFIMATICA),
        ("que llevo para dejar de hacer las cuentas a mano", OFIMATICA),
        ("quiero postular como asistente administrativo, que me conviene estudiar", OFIMATICA),
        ("trabajo en oficina y no se usar formulas", OFIMATICA),
        ("curso para manejar bien el office", OFIMATICA),
        ("algo basico de conectividad", REDES),
        ("quiero compartir internet entre varias pc de mi casa", REDES),
        ("me cuesta explicar mis ideas, que recomiendan", COMUNICACION),
        ("quiero mejorar mi forma de hablar en reuniones", COMUNICACION),
        ("quiero vender mejor hablando con los clientes", COMUNICACION),
        ("el de excel da certificado?", OFIMATICA),
        ("cuando empezo el de excel", OFIMATICA),
        ("curso excel info", OFIMATICA),
        ("a donde llamo", "contacto_canales"),
        ("un humano por favor", "contacto_canales"),
        ("mapa", "ubicacion_sede"),
        ("estan en cajamarca?", "ubicacion_sede"),
        ("tienen pagina de face", "redes_sociales"),
        ("son un instituto?", "empresa_descripcion"),
        ("info de horus", "empresa_descripcion"),
        ("hacia donde quiere llegar la empresa", "empresa_mision_vision"),
        ("con que instituciones trabajan", "convenios_resumen"),
        ("como hago un convenio con ustedes", "convenios_propuesta_inhouse"),
        ("como recupero mi diploma", "faq_certificado_perdido"),
        ("en cuanto tiempo responden un reclamo", "libro_reclamaciones"),
        ("quiero poner una denuncia por mal servicio", "libro_reclamaciones"),
        ("quiero dejar una sugerencia", "encuestas_satisfaccion"),
        ("me dan constancia al terminar", "cursos_certificados"),
        ("dan cursos para empresas", "capacitaciones_empresariales"),
        ("un curso solo para mi", "formacion_personalizada"),
        ("como hago para entrar al curso", "proceso_matricula_pasos"),
        ("horarios", "horario_atencion"),
        ("horarios", OFIMATICA),
        ("hay turno mañana?", OFIMATICA),
        ("curso para administradores", "convenio_administracion"),
        ("curso para administradores", "cat_listado_formacion"),
        ("algo para enfermeras tienen?", "cat_listado_formacion"),
        ("algo para economistas", "cat_listado_formacion"),
        ("proximos inicios", OFIMATICA),
        ("en que parte de cajamarca", "ubicacion_sede"),
        ("tienen un fono?", "contacto_canales"),
        ("cursitos hay?", "cat_listado_formacion"),
        ("muestra todo lo que dictan", "cat_listado_formacion"),
        ("que temas ensenan", "cat_listado_formacion"),
        ("al final dan algo que acredite", "cursos_certificados"),
        ("los profesores son titulados?", "empresa_equipo"),
        ("quien lo dicta", "empresa_equipo"),
        ("horario nocturno", REDES),
    ],
)
def test_formas_sencillas_de_preguntar(mensaje: str, ficha: str) -> None:
    reply = conversar(mensaje)
    assert ficha in fuentes(reply), reply.answer


@pytest.mark.parametrize(
    "mensaje",
    ["soy principiante en todo, que llevo", "dame opciones", "que opciones tengo para capacitarme",
     "algo de tecnologia para empezar", "necesito algo practico y rapido", "recomienda algo para docentes"],
)
def test_pedir_opciones_ofrece_los_cursos(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.intent == "course_recommendation", reply.answer


@pytest.mark.parametrize("mensaje", ["busco clases de guitarra", "clases de manejo dan?"])
def test_un_curso_que_no_existe_se_dice_claro(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.abstained and not reply.needs_clarification, reply.answer


@pytest.mark.parametrize("mensaje", ["quien es el presidente del peru", "donde compro un celular", "me prestas dinero",
                                     "quiero pedir un taxi", "alquilan aulas?"])
def test_lo_ajeno_se_declina(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert not reply.sources and reply.intent == "out_of_scope", reply.answer


def test_coordinar_un_grupo_no_explica_la_matricula_individual() -> None:
    reply = conversar("hay descuentos", "somos 10 trabajadores", "como coordino")
    assert "proceso_matricula_pasos" not in fuentes(reply), reply.answer
    assert {"convenios_propuesta_inhouse", "contacto_canales", "capacitaciones_empresariales"} & fuentes(reply)


@pytest.mark.parametrize("mensaje", ["que cursos tienen", "como me inscribo", "¿Cuál es su horario de atención?"])
def test_las_preguntas_normales_no_cambian(mensaje: str) -> None:
    assert conversar(mensaje).sources


@pytest.mark.parametrize(
    ("mensaje", "ficha"),
    [
        ("soy secretaria y quiero ser mas rapida con documentos", OFIMATICA),
        ("busco algo de computacion para oficina", OFIMATICA),
        ("ofimatica para principiantes tienen?", OFIMATICA),
        ("que estan dictando", "cat_listado_formacion"),
        ("tienen mas cursos aparte de esos", "cat_listado_formacion"),
        ("solo tienen 3 cursos?", "cat_listado_formacion"),
        ("q tienen", "cat_listado_formacion"),
        ("son confiables", "empresa_ruc_formalidad"),
        ("apuntame", "proceso_matricula_pasos"),
        ("dnd me anoto", "proceso_matricula_pasos"),
        ("formulario de registro", "proceso_matricula_pasos"),
        ("watsap", "contacto_canales"),
        ("escribanme porfa", "contacto_canales"),
        ("atencion al cliente", "contacto_canales"),
        ("necesito ayuda de una persona", "contacto_canales"),
        ("el diploma viene con horas?", "cursos_certificados"),
        ("donde deposito", "faq_medios_pago"),
        ("a nombre de mi empresa?", "faq_comprobantes"),
        ("si escribo de noche responden?", "horario_atencion"),
    ],
)
def test_segunda_revision_responde_con_su_ficha(mensaje: str, ficha: str) -> None:
    reply = conversar(mensaje)
    assert ficha in fuentes(reply), reply.answer


@pytest.mark.parametrize(
    "mensaje",
    ["quiero emprender, que curso me ayuda", "quiero aprovechar mis vacaciones estudiando",
     "que me conviene si trabajo todo el dia", "que curso tiene mas salida laboral", "no se cual"],
)
def test_una_recomendacion_vaga_muestra_los_cursos(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.intent == "course_recommendation" and reply.sources, reply.answer


def test_querer_trabajar_ahi_habla_de_postulaciones() -> None:
    assert "convocatorias laborales" in conversar("quiero trabajar ahi").answer


@pytest.mark.parametrize(
    ("mensaje", "intent"),
    [("aya gracias", "thanks"), ("q onda bro", "greeting")],
)
def test_cortesias_coloquiales(mensaje: str, intent: str) -> None:
    assert conversar(mensaje).intent == intent


def test_que_servicios_tienen_no_pide_aclaracion() -> None:
    reply = conversar("que cursos tienen", "que servicios tienen")
    assert not reply.needs_clarification, reply.answer


@pytest.mark.parametrize(
    ("turnos", "ficha"),
    [
        (("formas de pago", "explicame mejor"), "faq_medios_pago"),
        (("donde queda la sede", "no entendi"), "ubicacion_sede"),
        (("donde queda la sede", "no entendi", "repiteme porfa"), "ubicacion_sede"),
        (("hay descuentos", "para grupos"), "capacitaciones_empresariales"),
        (("hay descuentos", "para grupos", "somos 10 trabajadores"), "capacitaciones_empresariales"),
        (("formas de pago", "somos 10 trabajadores"), "convenios_propuesta_inhouse"),
    ],
)
def test_seguimiento_no_pierde_el_tema(turnos: tuple[str, ...], ficha: str) -> None:
    reply = conversar(*turnos)
    assert ficha in fuentes(reply), reply.answer


@pytest.mark.parametrize(
    ("turnos", "ficha"),
    [
        (("que convenios tienen", "el primero"), "convenio_enfermeria"),
        (("que convenios tienen", "el primero", "sigue vigente?"), "convenio_enfermeria"),
        (("que convenios tienen", "el ultimo"), "convenio_enfermeria_libertad"),
        (("de computacion",), "cat_listado_formacion"),
        (("algo de computadoras",), "cat_listado_formacion"),
        (("trabajo de dia, que curso puedo llevar de noche",), REDES),
    ],
)
def test_ordinales_de_convenios_y_temas_sueltos(turnos: tuple[str, ...], ficha: str) -> None:
    reply = conversar(*turnos)
    assert ficha in fuentes(reply), reply.answer


@pytest.mark.parametrize("mensaje", ["cuanto gana el gerente", "estan licenciados por sunedu"])
def test_un_dato_que_no_se_publica_no_pide_aclaracion(mensaje: str) -> None:
    reply = conversar(mensaje)
    assert reply.abstained and not reply.needs_clarification, reply.answer


@pytest.mark.parametrize(
    ("turnos", "ficha"),
    [
        (("recomiendame algo", "para trabajar en oficina", "cuanto dura ese", "hay otro?"), "cat_listado_formacion"),
        (("horario de atencion", "sabados tambien?", "y domingos", "ok", "entonces voy el lunes"), "horario_atencion"),
        (("como me inscribo", "y despues"), "proceso_matricula_pasos"),
        (("necesito asesoria", "para mi empresa"), "asesoramiento_empresarial"),
        (("curso de redes", "cuentame mas", "que se aprende"), REDES),
        (("tienen clases los domingos", "entonces sabados"), OFIMATICA),
    ],
)
def test_frases_sueltas_siguen_el_tema(turnos: tuple[str, ...], ficha: str) -> None:
    reply = conversar(*turnos)
    assert ficha in fuentes(reply), reply.answer

