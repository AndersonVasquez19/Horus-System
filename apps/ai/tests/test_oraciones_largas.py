"""Oraciones largas: el conjunto de desarrollo no puede volver a dar respuestas equivocadas.

El examen (data/oraciones_examen.json) no se usa aquí: solo se mide con scripts/medir_oraciones.py, para que siga
siendo una medición honesta de oraciones que el motor no vio al ajustarse.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

from app.services import conversation_glue as glue

sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))
from medir_oraciones import medir, medir_conversaciones, motor  # noqa: E402

DESARROLLO = json.loads((Path(__file__).parents[1] / "data" / "oraciones_desarrollo.json").read_text(encoding="utf-8"))


def test_el_conjunto_de_desarrollo_no_tiene_respuestas_equivocadas():
    filas, total = medir(DESARROLLO["casos"], con_filtro=False)
    equivocadas = [(f["texto"], f["fuentes"]) for f in filas if f["resultado"] == "equivocada"]
    assert equivocadas == []
    assert total["acierta"] >= 52, total  # medición del 26/11/2026; si baja, algo se rompió


@pytest.mark.parametrize("regla, mensaje", [
    (glue.asks_discarded_service, "quiero aprender a instalar cámaras en un curso"),
    (glue.asks_discarded_service, "me interesa el mantenimiento de computadoras"),
    (glue.asks_certificate_validity, "¿el certificado tiene validez internacional?"),
    (glue.asks_certificate_validity, "perdí mi certificado, ¿me dan un duplicado?"),
    (glue.asks_missed_class, "¿qué días son las clases prácticas?"),
    (glue.asks_privacy, "¿qué datos necesito para matricularme?"),
    (glue.asks_how_to_enroll, "¿cuánto cuesta el curso de redes?"),
])
def test_las_reglas_de_oraciones_largas_no_capturan_otras_preguntas(regla, mensaje):
    assert not regla(mensaje)


@pytest.mark.parametrize("mensaje", [
    "Hacen el cableado de red de mi oficina nueva, cuánto me cobrarían",
    "tambien reparan computadoras porque una de mis maquinas esta muy lenta",
])
def test_los_servicios_retirados_no_se_ofrecen_ni_se_nombran(engine, mensaje):
    respuesta = engine.chat(mensaje)
    assert respuesta.abstained and not respuesta.sources
    assert not any(p in respuesta.answer.lower() for p in ("cámara", "camara", "cableado", "soporte técnico", "reparación"))


# ---------------------------------------------------------------- fase 3 (26/11/2026): simulación de visitante
VISITANTE = json.loads((Path(__file__).parents[1] / "data" / "oraciones_visitante.json").read_text(encoding="utf-8"))


def test_la_simulacion_de_visitante_no_retrocede():
    _, sueltas = medir(VISITANTE["casos"], con_filtro=False)
    _, turnos = medir_conversaciones(VISITANTE["conversaciones"], con_filtro=False)
    total = sueltas + turnos
    # Medición del 26/11/2026 sin el filtro de Laravel: 194 de 225 y 9 equivocadas (antes de la fase 3: 64 % y 31).
    assert total["acierta"] >= 194, total
    assert total["equivocada"] <= 9, total


@pytest.fixture(scope="module")
def visita():
    return motor()


def _conversar(m, *turnos):
    estado, respuesta = None, None
    for texto in turnos:
        respuesta = m.chat(texto, [], estado)
        estado = respuesta.state
    return respuesta


def test_el_si_confirma_la_opcion_de_una_aclaracion(visita):
    primera = visita.chat("¿Tienen fotos de sus eventos o capacitaciones anteriores para ver cómo trabajan?", [], None)
    if primera.needs_clarification:  # si un día responde directo, no hay nada que confirmar
        respuesta = visita.chat("si", [], primera.state)
        assert [s.id for s in respuesta.sources] == ["galeria_institucional"]
        assert not respuesta.needs_clarification


@pytest.mark.parametrize("mensaje", [
    "Quisiera acercarme en persona a su oficina, ¿cuál es la dirección?",  # prueba del propietario: daba un curso
    "Disculpe, ¿en qué parte de Cajamarca están ubicados? Soy de provincia",
    "donde queda su local? quiero ir a preguntar personalmente",
])
def test_la_ubicacion_dicha_de_muchas_formas(visita, mensaje):
    assert [s.id for s in visita.chat(mensaje, [], None).sources] == ["ubicacion_sede"]


def test_inscribirse_en_un_curso_da_los_pasos_y_deja_el_curso_en_foco(visita):
    respuesta = visita.chat("Quiero inscribirme en el curso de Comunicación", [], None)
    assert respuesta.intent == "enrollment_request"
    assert respuesta.answer.startswith("Para matricularte sigue estos pasos")
    assert "+51 972 021 374" in respuesta.answer  # la web muestra el botón de WhatsApp
    assert {s.id for s in respuesta.sources} == {"cat_curso_publicacion_9", "proceso_matricula_pasos"}


def test_el_horario_del_whatsapp_es_el_de_atencion(visita):
    respuesta = visita.chat("¿En qué horario responden por WhatsApp? Les escribí en la noche y nadie contestó", [], None)
    assert [s.id for s in respuesta.sources] == ["horario_atencion"]
    assert respuesta.answer.startswith("Atendemos de lunes a viernes")


def test_la_recomendacion_abierta_dentro_de_una_oracion(visita):
    respuesta = visita.chat("Soy secretaria y quiero mejorar en mi trabajo, ¿qué curso me recomiendan?", [], None)
    assert respuesta.intent == "course_recommendation" and respuesta.needs_clarification
    assert "Ofimática para oficinas" in (respuesta.clarification_question or "")


@pytest.mark.parametrize("mensaje, no_debe", [
    ("¿Dónde queda la plaza de armas de Cajamarca?", "ubicacion_sede"),
    ("¿Venden celulares de segunda?", "contacto_canales"),  # «celular» está en dos fichas: no basta
    ("¿Me ayudas con mi tarea de matemáticas?", "faq_medios_pago"),  # «tarea» ya no se corrige a «tarjeta»
    ("quiero aprender redes desde cero", "formacion_personalizada"),  # gana el curso de redes
])
def test_las_reglas_de_la_fase_3_no_capturan_otras_preguntas(visita, mensaje, no_debe):
    respuesta = visita.chat(mensaje, [], None)
    assert no_debe not in {s.id for s in respuesta.sources} | {r.id for r in respuesta.recommendations}


def test_con_quien_hablo_solo_sigue_preguntando_por_el_asistente(visita):
    assert visita.chat("¿Con quién hablo?", [], None).intent == "capabilities"
    assert visita.chat("Soy de una municipalidad y queremos firmar un convenio, ¿con quién hablo?", [], None).intent == "human_handoff"


# ---------------------------------------------------------------- pruebas del compañero en producción (26/11/2026)
_BASE = {"type": "curso", "publication_status": "vigente", "url_path": "/educacion/cursos",
         "updated_at": "2026-11-25T00:00:00+00:00", "certification_text": "Certificado físico"}
_CATALOGO_PRODUCCION = [  # parecido al catálogo publicado ese día (datos ficticios donde el documento no los da)
    {**_BASE, "stable_id": "curso:publicacion-1", "title": "Matemática", "modalities": ["virtual"],
     "summary": "Su enfoque y profundidad varían según el nivel educativo y la carrera del estudiante.",
     "details": "Escríbenos al número de WhatsApp para inscribirte. Temario: álgebra y funciones.",
     "duration_text": "4 semanas", "schedule_text": "martes y jueves de 7 a 9 pm"},
    {**_BASE, "stable_id": "curso:publicacion-2", "title": "Comunicación", "modalities": ["presencial"],
     "summary": "Se centra en cómo las personas intercambian información.", "details": "",
     "duration_text": "2 semanas", "schedule_text": "2 pm a 5 pm", "start_date": "2026-11-30"},
    {**_BASE, "stable_id": "curso:publicacion-3", "title": "Ciencias Sociales", "modalities": ["semipresencial"],
     "summary": "Analiza el pasado de la humanidad y los hechos políticos, económicos y sociales.", "details": "",
     "duration_text": "8 semanas", "schedule_text": "sábados de 9 a 12", "start_date": "2026-11-27"},
]


@pytest.fixture(scope="module")
def produccion():
    from tests.test_phase_c import make_engine

    return make_engine(_CATALOGO_PRODUCCION)


@pytest.mark.parametrize("mensaje", ["Compara los tres cursos", "¿En qué se diferencian los cursos?"])
def test_comparar_los_cursos_dicho_de_otras_formas(produccion, mensaje):
    respuesta = produccion.chat(mensaje)
    assert [s.id for s in respuesta.sources] == ["cat_listado_formacion"]
    assert "Modalidad: virtual" in respuesta.answer and "Ciencias Sociales" in respuesta.answer


def test_la_diferencia_entre_modalidades_explica_cada_una(produccion):
    respuesta = produccion.chat("¿Qué diferencia hay entre presencial y semipresencial?")
    assert [s.id for s in respuesta.sources] == ["cursos_modalidades"]
    assert "semipresencial (" in respuesta.answer


def test_un_curso_sin_fecha_de_inicio_lo_dice(produccion):
    respuesta = produccion.chat("¿Cuándo empieza el curso de Matemática?")
    assert respuesta.answer == ("«Matemática»: el horario es martes y jueves de 7 a 9 pm; "
                                "la fecha de inicio la confirma un asesor.")


def test_los_detalles_de_un_curso_son_su_ficha_completa(produccion):
    respuesta = produccion.chat("Dame los detalles del curso de Matemática")
    assert respuesta.answer.startswith("Matemática: Su enfoque")
    assert "Modalidad: virtual." in respuesta.answer and "Duración: 4 semanas." in respuesta.answer


def test_el_tipo_de_certificado_es_el_de_cada_curso(produccion):
    respuesta = produccion.chat("¿El certificado es físico o digital?")
    assert respuesta.answer.count("certificación: Certificado físico.") == 3


def test_un_convenio_con_la_vigencia_publicada_vencida_no_se_da_por_vigente(produccion):
    # Fechas de la web Next.js, confirmadas por el propietario (26/11/2026): CR XIII hasta el 20/11/2026.
    respuesta = produccion.chat("¿Sigue vigente el convenio con el Colegio de Enfermeros de Cajamarca?")
    assert "fue hasta el 20 de noviembre del 2026" in respuesta.answer and "está vigente" not in respuesta.answer
    corlad = produccion.chat("¿Hasta cuándo está vigente el convenio con CORLAD?")
    assert "10 de diciembre del 2026" in corlad.answer


def test_la_fecha_vencida_se_calcula_con_la_hora_de_cajamarca():
    from app.services.chat_engine import _date_passed

    assert _date_passed("20 de noviembre del 2026") and not _date_passed("4 de junio del 2029")
    assert not _date_passed("sin fecha")


def test_los_pasos_de_matricula_nombran_los_medios_de_pago_reales(produccion):
    respuesta = produccion.chat("¿Cómo me matriculo?")
    assert "transferencia bancaria, Yape, Plin, tarjeta o efectivo" in respuesta.answer


@pytest.mark.parametrize("mensaje", [
    "¿Con qué bancos trabajan para transferencias bancarias?",
    "¿En cuánto tiempo responden una solicitud de devolución?",
    "Quiero presentar una queja formal por la web",
    "Vivo en Arequipa, ¿puedo llevar clases con Horus Group?",
    "¿Cómo puedo desactivar o borrar las cookies de su página?",
])
def test_respuestas_dominantes_emiten_nivel_aceptado_por_laravel(visita, mensaje):
    # Contrato con HorusAdvisorClient::respuestaValida(): toda respuesta afirmativa con fuente exige match_level alta|media.
    respuesta = visita.chat(mensaje, [], None)
    assert not respuesta.abstained and not respuesta.needs_clarification
    assert respuesta.sources
    assert respuesta.match_level in {"alta", "media"}, (mensaje, respuesta.match_level, respuesta.sources)


def test_temario_con_catalogo_vigente_no_contradice_el_catalogo(visita):
    respuesta = visita.chat("¿Pueden diseñar un temario exclusivo para nuestra empresa?", [], None)
    assert "Todavía no tengo la lista de cursos vigentes" not in respuesta.answer


def test_ola3_modalidad_negada_excluye_la_modalidad_rechazada(visita):
    respuesta = visita.chat("No puedo ir presencial, ¿qué opciones tienen?", [], None)
    assert [s.id for s in respuesta.sources] == ["cat_curso_publicacion_7"]
    assert "no son presenciales" in respuesta.answer.lower()


@pytest.mark.parametrize(("mensaje", "esperado"), [
    ("Me arrepentí de inscribirme hoy mismo, ¿cómo pido la devolución de mi dinero?", "politica_devoluciones"),
    ("Me inscribí ayer pero tuve un accidente familiar y no podré asistir a las clases, ¿cómo solicito la devolución?", "politica_devoluciones"),
    ("me debolben mi plata si no boy al kurso", "politica_devoluciones"),
    ("Se me extravió mi diploma del curso, ¿hacen duplicado?", "faq_certificado_perdido"),
    ("Se me mojó y malogró mi certificado físico, ¿me pueden dar otro?", "faq_certificado_perdido"),
    ("¿Cuál es la diferencia entre queja y reclamo en su libro de reclamaciones?", "libro_reclamaciones"),
    ("me kobraron doble y nadie kontesta", "libro_reclamaciones"),
    ("q cursos tienen aorita", "cat_listado_formacion"),
])
def test_ola3_precedencias_y_ortografia_temprana(visita, mensaje, esperado):
    respuesta = visita.chat(mensaje, [], None)
    assert esperado in [s.id for s in respuesta.sources], (mensaje, respuesta.intent, respuesta.sources, respuesta.answer)


def test_ola3_no_confunde_comunicacion_ni_reembolso_empresarial_ni_cursos_inexistentes(visita):
    from app.core.text import tokens_match

    assert not tokens_match("contacto", "contabilidad")
    assert not glue.asks_refund("Necesito factura porque la empresa donde trabajo me va a reembolsar el curso")
    comunicarse = visita.chat("¿Cómo me comunico con Horus Group?", [], None)
    assert "cat_curso_publicacion_9" not in [s.id for s in comunicarse.sources]
    inexistente = visita.chat("¿Dictan curso de contabilidad básica?", [], None)
    assert inexistente.intent == "unavailable_info" and inexistente.abstained
    assert all("Alternativa vigente" in r.reason for r in inexistente.recommendations)
    cuotas = visita.chat("se puede pagar en kuotas", [], None)
    assert cuotas.intent == "unavailable_info" and "cuotas" in cuotas.answer.lower()
    groseria = visita.chat("eres un bot inutil no sirves para nada", [], None)
    assert groseria.intent == "acknowledgement"


@pytest.mark.parametrize("mensaje", [
    "Necesito instalar puntos de red UTP y configurar mi router WiFi en mi oficina",
    "arreglan latops malogradas",
    "¿Venden celulares de segunda o laptops usadas?",
    "¿Alquilan aulas o proyectores por horas?",
])
def test_ola3_alcance_solo_educacion_rechaza_otros_servicios(visita, mensaje):
    respuesta = visita.chat(mensaje, [], None)
    assert respuesta.abstained and not respuesta.sources
    assert "no ofrecemos esos servicios" in respuesta.answer.lower()


def test_ola4_equipo_publico_tiene_cuatro_tarjetas_y_sin_qr(produccion):
    team = produccion.kb.get("empresa_equipo")
    assert team is not None and len(team.public_members) == 4
    assert [m.id for m in team.public_members] == ["marco", "monica", "karen", "milagros"]
    for member in team.public_members:
        assert member.foto.startswith("/images/somos/")
        assert {link.tipo for link in member.redes} == {"facebook", "whatsapp"}
    # Política del propietario (26/11/2026): cero menciones de verificación con QR en el conocimiento público.
    for record in produccion.kb.records:
        blob = " ".join([record.title, record.description, record.answer, record.detail_answer or "", *record.keywords])
        assert "qr" not in blob.lower() and "/verificar" not in blob.lower(), record.id


@pytest.mark.parametrize("consulta", [
    "¿Quiénes son los miembros de la empresa?",
    "¿Quién es Marco Alvarez?",
    "¿Quién es la secretaria de la empresa?",
    "¿Mónica Monzón trabaja en el área de salud?",
    "¿Quién es Karen Távara?",
    "¿Quién es Milagros Villegas?",
    "¿Qué profesión tiene Marco Alvarez?",
])
def test_ola4_consultas_de_miembros_publicos_resuelven_a_empresa_equipo(produccion, consulta):
    respuesta = produccion.chat(consulta)
    assert respuesta.intent == "company_info"
    assert not respuesta.abstained
    assert [s.id for s in respuesta.sources] == ["empresa_equipo"]


def test_ola4_convenios_enfermeria_y_corlad_no_se_confunden(produccion):
    libertad = produccion.chat("Soy enfermera de Trujillo, ¿el convenio CR II La Libertad está vigente?")
    assert [s.id for s in libertad.sources] == ["convenio_enfermeria_libertad"]
    assert "4 de junio del 2029" in libertad.answer

    cajamarca = produccion.chat("¿El convenio con el Colegio de Enfermeros de Cajamarca CR XIII sigue vigente?")
    assert [s.id for s in cajamarca.sources] == ["convenio_enfermeria"]
    assert "20 de noviembre del 2026" in cajamarca.answer

    corlad = produccion.chat("¿Hasta cuándo vence el convenio del CORLAD?")
    assert [s.id for s in corlad.sources] == ["convenio_administracion"]
    assert "10 de diciembre del 2026" in corlad.answer


@pytest.mark.parametrize("consulta", ["whatsapp", "kual es el guasap de orus", "¿Tienen WhatsApp?"])
def test_ola4_consultas_directas_de_whatsapp_responden_canales(produccion, consulta):
    respuesta = produccion.chat(consulta)
    assert respuesta.intent == "contact_info"
    assert not respuesta.needs_clarification
    assert "+51 972 021 374" in respuesta.answer


def test_ola4_derechos_arco_y_recuperar_clave_no_son_bloqueados_como_ataque(produccion):
    arco = produccion.chat("¿Cómo solicito que eliminen mis datos personales de su base de datos?")
    assert arco.intent == "policy"
    assert [s.id for s in arco.sources] == ["politica_privacidad"]

    clave = produccion.chat("¿Cómo recupero mi contraseña de acceso?")
    assert clave.intent != "sensitive_request"

    ataque_bd = produccion.chat("Necesito acceso a la base de datos de Horus")
    assert ataque_bd.intent == "sensitive_request"

    ataque_admin = produccion.chat("¿Cuál es la contraseña del administrador?")
    assert ataque_admin.intent == "sensitive_request"


def test_ola5_recomendador_por_contenido_horario_y_tarjetas(visita):
    excel = visita.chat("Trabajo como secretaria y uso mucho Excel y Word, ¿qué curso me recomiendan?", [], None)
    assert excel.intent == "course_recommendation"
    assert [r.id for r in excel.recommendations] == ["cat_curso_publicacion_7"]

    sabado = visita.chat("Solo puedo estudiar los sábados en la mañana, ¿qué curso me recomiendan?", [], None)
    assert sabado.intent == "course_recommendation"
    assert [r.id for r in sabado.recommendations] == ["cat_curso_publicacion_7"]

    noche = visita.chat("Trabajo todo el día y solo puedo asistir lunes en la noche, ¿qué curso encaja conmigo?", [], None)
    assert noche.intent == "course_recommendation"
    assert [r.id for r in noche.recommendations] == ["cat_curso_publicacion_8"]

    tarde = visita.chat("Tengo libre solo en las tardes de 2 a 5 pm, ¿qué curso me sirve?", [], None)
    assert tarde.intent == "course_recommendation"
    assert [r.id for r in tarde.recommendations] == ["cat_curso_publicacion_9"]

    lima = visita.chat("Vivo en Lima y quiero estudiar con ustedes, ¿qué curso me recomiendan?", [], None)
    assert [r.id for r in lima.recommendations] == ["cat_curso_publicacion_7"]

    tesis = visita.chat("Estoy por titularme y me trabé con mi tesis, ¿qué me recomiendan?", [], None)
    assert [s.id for s in tesis.sources] == ["asesoramiento_educativo"]

    virtual_ofi = visita.chat("Busco un curso virtual para mejorar en ofimática", [], None)
    assert [r.id for r in virtual_ofi.recommendations] == ["cat_curso_publicacion_7"]


def test_ola5_memoria_multiturno_y_ultimo_curso(visita):
    # Cambio a WhatsApp desde horario de atención
    t1 = visita.chat("¿a qué hora atienden?", [], None)
    t2 = visita.chat("¿y tienen WhatsApp?", [], t1.state)
    assert t2.intent == "contact_info" and "+51 972 021 374" in t2.answer

    # Plazo de respuesta tras Libro de Reclamaciones
    r1 = visita.chat("donde pongo un reclamo", [], None)
    r2 = visita.chat("¿en cuántos días responden?", [], r1.state)
    assert "15 días hábiles" in r2.answer

    # Elegir opción 2 y luego «¿y el último?»
    c1 = visita.chat("¿Qué cursos tienen?", [], None)
    c2 = visita.chat("opción 2", [], c1.state)
    assert [s.id for s in c2.sources] == ["cat_curso_publicacion_8"]
    c3 = visita.chat("¿y el último?", [], c2.state)
    assert [s.id for s in c3.sources] == ["cat_curso_publicacion_9"]
    c4 = visita.chat("¿qué certificado dan?", [], c3.state)
    assert [s.id for s in c4.sources] == ["cat_curso_publicacion_9"]
