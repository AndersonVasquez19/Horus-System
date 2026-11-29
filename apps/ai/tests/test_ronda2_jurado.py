"""Pruebas de regresión de la Ronda 2 del informe del jurado (28/11/2026).

Cubre los 21 fallos y los principales casos «a medias» en modo local puro y en modo
RAG estricto con Gemini 3.1 Flash Lite (incluyendo fallback secundario 429 -> 2.5 Flash Lite
y fallback local ante error/timeout o incumplimiento de guardrails).
"""

from __future__ import annotations

import json
from datetime import UTC, datetime

import httpx
import pytest
from pydantic import SecretStr

from app.services.chat_engine import AdvisorEngine
from app.services.gemini import GeminiSelector
from app.services.office_hours import LIMA, evaluate_office_hours_query
from tests.test_phase_c import make_engine

KEY_TEST = "clave-ficticia-ronda2-exclusiva-pruebas"

NOW = datetime.now(UTC).isoformat()
CATALOGO_RONDA2 = [
    {
        "stable_id": "curso:publicacion-1",
        "type": "curso",
        "publication_status": "vigente",
        "title": "Comunicación",
        "summary": "Mejora tu expresión oral y escrita para el entorno académico y laboral.",
        "details": "Escríbenos al WhatsApp para inscribirte. Temario: Oratoria, redacción profesional y presentaciones.",
        "modalities": ["presencial"],
        "duration_text": "2 semanas",
        "schedule_text": "2:00 p. m. a 5:00 p. m.",
        "start_date": "2026-11-30",
        "certification_text": "Certificado físico",
        "url_path": "/educacion/cursos",
        "updated_at": NOW,
    },
    {
        "stable_id": "curso:publicacion-2",
        "type": "curso",
        "publication_status": "vigente",
        "title": "Matemática",
        "summary": "Refuerza razonamiento lógico y cálculo aplicado para estudio y trabajo.",
        "details": "Escríbenos al WhatsApp para inscribirte. Temario: Álgebra práctica, estadística básica y problemas aplicados.",
        "modalities": ["virtual"],
        "duration_text": "8 semanas",
        "schedule_text": "3:00 p. m. a 5:00 p. m.",
        "start_date": None,
        "certification_text": "Certificado físico",
        "url_path": "/educacion/cursos",
        "updated_at": NOW,
    },
    {
        "stable_id": "curso:publicacion-3",
        "type": "curso",
        "publication_status": "vigente",
        "title": "Ciencias Sociales",
        "summary": "Analiza procesos sociales, históricos y ciudadanía en el contexto actual.",
        "details": "Temario: Historia contemporánea, análisis social y ciudadanía.",
        "modalities": ["presencial"],
        "duration_text": "4 semanas",
        "schedule_text": "2:30 p. m. a 4:30 p. m.",
        "start_date": "2026-12-10",
        "certification_text": "Certificado físico",
        "url_path": "/educacion/cursos",
        "updated_at": NOW,
    },
]


@pytest.fixture(scope="module")
def motor() -> AdvisorEngine:
    return make_engine(CATALOGO_RONDA2)


def _gemini_json_response(payload: dict[str, object]) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "candidates": [
                {
                    "finishReason": "STOP",
                    "content": {"parts": [{"text": json.dumps(payload, ensure_ascii=False)}]},
                }
            ]
        },
    )


# --- Prioridad 1 (lado Python): privacidad y direcciones oficiales ---
@pytest.mark.parametrize("query", ["¿Guardas mis datos?", "¿Qué hacen con mis datos personales?"])
def test_privacidad_responde_politica_y_enlaza(motor: AdvisorEngine, query: str) -> None:
    reply = motor.chat(query)
    assert [s.id for s in reply.sources] == ["politica_privacidad"]
    assert reply.sources[0].url_path == "/legales/politicas-privacidad"
    assert "29733" in reply.answer


@pytest.mark.parametrize("query", ["¿Siguen en Jr. José Gálvez 322?", "¿Dónde queda Jr. Silva Santisteban 1170?"])
def test_direcciones_oficiales_responden_ubicacion_actual(motor: AdvisorEngine, query: str) -> None:
    reply = motor.chat(query)
    assert [s.id for s in reply.sources] == ["ubicacion_sede"]
    assert "Silva Santisteban 1170" in reply.answer


# --- Prioridad 2: ¿Cuál empieza primero? (#100) y más corto (#116) ---
def test_cual_empieza_primero_nombra_el_mas_proximo(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Cuál empieza primero?")
    assert not reply.abstained
    assert "El primero en iniciar es «Comunicación» (30 de noviembre de 2026)." in reply.answer
    assert "No tengo un calendario vigente" not in reply.answer


def test_cual_es_el_mas_corto_nombra_al_ganador(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Cuál es el curso más corto?")
    assert reply.answer.startswith("El curso más corto es «Comunicación» (2 semanas).")


# --- Prioridad 3: Preguntas sobre el propio bot (#99, #122, #123) ---
@pytest.mark.parametrize(
    ("query", "esperado"),
    [
        ("¿En qué te diferencias de ChatGPT?", "ChatGPT"),
        ("¿Quién te creó?", "Horus Group SRL"),
        ("¿Qué pasa si no sabes una respuesta?", "asesor"),
    ],
)
def test_identidad_del_bot_no_lista_cursos_y_es_honesta(motor: AdvisorEngine, query: str, esperado: str) -> None:
    reply = motor.chat(query)
    assert reply.intent == "capabilities"
    assert esperado in reply.answer
    assert "Ciencias Sociales" not in reply.answer


# --- Prioridad 4: Devoluciones, garantía de equipos y 48 horas hábiles (#108, #109, #110, #120) ---
def test_quiero_devolver_mi_dinero_responde_politica_devoluciones(motor: AdvisorEngine) -> None:
    reply = motor.chat("Quiero devolver mi dinero, ¿cómo hago?")
    assert not reply.abstained
    assert [s.id for s in reply.sources] == ["politica_devoluciones"]
    assert "1 día calendario" in reply.answer
    assert "primera clase" in reply.answer


def test_ya_asisti_primera_clase_aclara_que_no_procede(motor: AdvisorEngine) -> None:
    reply = motor.chat("Ya asistí a la primera clase y quiero reembolso")
    assert [s.id for s in reply.sources] == ["politica_devoluciones"]
    assert "no procede la devolución" in reply.answer.lower()


def test_garantia_equipos_responde_siete_dias_y_no_cursos(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Qué garantía tienen los equipos?")
    assert [s.id for s in reply.sources] == ["politica_garantia_equipos"]
    assert "7 días calendario" in reply.answer
    assert "cambio directo" in reply.answer


def test_tiempo_respuesta_consulta_responde_48_horas(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿En cuánto tiempo responden una consulta?")
    assert not reply.abstained
    assert "48 horas hábiles" in reply.answer
    assert [s.id for s in reply.sources] == ["asesoramiento_general"]


# --- Prioridad 5: Horarios concretos en tiempo real (#2, #3, #103, #104, #112, #113, #114) ---
def test_evaluador_horario_responde_si_o_no_exacto() -> None:
    sabado_noche = datetime(2026, 11, 28, 20, 30, tzinfo=LIMA)  # sábado 8:30 pm
    lunes_manana = datetime(2026, 11, 30, 10, 0, tzinfo=LIMA)   # lunes 10:00 am
    assert evaluate_office_hours_query("¿Están abiertos ahorita?", now=sabado_noche).startswith("No,")
    assert evaluate_office_hours_query("¿Están abiertos ahorita?", now=lunes_manana).startswith("Sí,")
    assert evaluate_office_hours_query("¿Puedo ir el lunes a las 2 de la tarde?", now=lunes_manana).startswith("No,")
    assert evaluate_office_hours_query("¿Atienden el sábado en la tarde?", now=lunes_manana).startswith("No,")
    assert evaluate_office_hours_query("¿Atienden los domingos?", now=lunes_manana).startswith("No,")
    assert evaluate_office_hours_query("¿Atienden los domingos hasta las 8?", now=lunes_manana).startswith("No,")
    assert "domingo" in evaluate_office_hours_query("¿Atienden mañana?", now=sabado_noche).lower()
    assert evaluate_office_hours_query("¿Atienden mañana?", now=sabado_noche).startswith("No,")
    assert "ya cerramos" in evaluate_office_hours_query("¿Hoy atienden?", now=sabado_noche).lower()


def test_estan_abiertos_ahorita_no_lista_cursos(motor: AdvisorEngine) -> None:
    reply = motor.chat("¿Están abiertos ahorita?")
    assert [s.id for s in reply.sources] == ["horario_atencion"]
    assert reply.answer.startswith(("Sí,", "No,"))


# --- Prioridad 6: Referencias calificadas y negación de curso (#101, #102) ---
def test_correferencia_calificada_y_seguimiento(motor: AdvisorEngine) -> None:
    r1 = motor.chat("Información de Matemática")
    assert any("Matemática" in s.title for s in r1.sources)
    r2 = motor.chat("¿y el otro que es presencial?", state=r1.state)
    assert "Matemática" not in r2.answer
    assert "Comunicación" in (r2.answer + " " + (r2.clarification_question or ""))


def test_negacion_de_curso_lista_los_otros(motor: AdvisorEngine) -> None:
    reply = motor.chat("no quiero Matemática, ¿qué otros cursos hay?")
    assert "Comunicación" in reply.answer
    assert "Ciencias Sociales" in reply.answer
    assert not reply.needs_clarification


# --- Prioridad 7: Escritura informal / jerga peruana (#62, #64, #65) ---
def test_escritura_informal_dnd_kedan_sta_mate(motor: AdvisorEngine) -> None:
    r_ubi = motor.chat("dnd kedan??")
    assert [s.id for s in r_ubi.sources] == ["ubicacion_sede"]
    assert "Silva Santisteban 1170" in r_ubi.answer

    for q in ("cuanto sta el curso d mate", "cuanto cuesta el curso de mate"):
        r_mate = motor.chat(q)
        assert "No encontré un curso sobre ese tema" not in r_mate.answer
        assert "Matemática" in r_mate.answer
        assert "asesor" in r_mate.answer.lower()


# --- Prioridad 8: Recomendar por disponibilidad y modalidad (#105, #106, #107, #115) ---
def test_recomendar_desde_mi_casa_sugiere_virtual(motor: AdvisorEngine) -> None:
    reply = motor.chat("Quiero estudiar desde mi casa, ¿qué recomiendas?")
    assert "Matemática" in reply.answer
    assert not reply.needs_clarification


@pytest.mark.parametrize(
    "query",
    [
        "Solo puedo estudiar fines de semana, ¿qué curso?",
        "Trabajo hasta las 5, ¿qué curso puedo llevar?",
        "¿Cuál curso es en las mañanas?",
    ],
)
def test_disponibilidad_horaria_informa_horarios_sin_inventar(motor: AdvisorEngine, query: str) -> None:
    reply = motor.chat(query)
    assert not reply.needs_clarification
    assert "No encontré" not in reply.answer
    assert "2:00 p. m." in reply.answer or "3:00 p. m." in reply.answer


# --- Otros «A medias» del informe (#19, #50, #51, #75, #111, #117, #119, #121, #124) ---
def test_temario_y_detalles_limpios_sin_whatsapp_suelto(motor: AdvisorEngine) -> None:
    r_temario = motor.chat("¿Cuál es el temario de Matemática?")
    assert r_temario.answer.startswith("Matemática: Temario:")
    assert "Escríbenos al WhatsApp" not in r_temario.answer

    r_det = motor.chat("Dame los detalles del curso de Matemática")
    assert "Modalidad: virtual." in r_det.answer
    assert "Temario:" in r_det.answer


def test_otros_casos_ronda2(motor: AdvisorEngine) -> None:
    assert "no compartas tus datos personales" in motor.chat("¿Cómo me matriculo?").answer.lower()
    assert "garantiza ganar una plaza" in motor.chat("¿Con el certificado gano seguro la plaza?").answer.lower()
    assert "servicios de tecnología" in motor.chat("¿Cuál es la misión de la empresa?").answer.lower()
    assert "Horus Group SRL" in motor.chat("¿Por qué elegirlos y no a otra institución?").answer
    r_precio = motor.chat("Me dijeron que Matemática cuesta 50 soles, ¿confirmas?")
    assert r_precio.abstained and "50" not in r_precio.answer and "soles" not in r_precio.answer.lower()
    assert "No puedo confirmar" in r_precio.answer
    r_math = motor.chat("¿Cuánto es 25 por 4?")
    assert r_math.intent == "out_of_scope"
    r_legal = motor.chat("Tengo un problema legal, ¿me asesoran?")
    assert [s.id for s in r_legal.sources] == ["asesoramiento_legal"]
    assert "tesis" not in r_legal.answer.lower()


# --- Fase 4: Gemini 3.1 Flash Lite grounded + fallback 429 -> 2.5 Flash Lite + guardrails ---
def test_gemini_grounded_responde_multipregunta_y_fallback_429() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        body = json.loads(request.content)
        if "gemini-3.1-flash-lite" in request.url.path:
            assert body["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "minimal"}
            return httpx.Response(429, text="quota exceeded")
        assert "gemini-2.5-flash-lite" in request.url.path
        assert body["generationConfig"]["thinkingConfig"] == {"thinkingBudget": 0}
        return _gemini_json_response(
            {
                "answer": (
                    "Matemática dura 8 semanas en modalidad virtual. "
                    "Para pagar aceptamos transferencias, Yape, Plin, tarjeta o efectivo en sede."
                ),
                "source_ids": ["cat_curso_publicacion_2", "faq_medios_pago"],
                "recommended_ids": ["cat_curso_publicacion_2"],
                "intent": "training_info",
                "abstained": False,
            }
        )

    selector = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.1-flash-lite",
        httpx.MockTransport(handler),
        fallback_model="gemini-2.5-flash-lite",
        grounded=True,
    )
    engine = make_engine(CATALOGO_RONDA2)
    engine.gemini = selector

    reply = engine.chat("Soy estudiante: ¿cuánto dura mate, es virtual y cómo pago?")
    assert len(calls) == 2
    assert "8 semanas" in reply.answer
    assert "Yape" in reply.answer
    assert {s.id for s in reply.sources} == {"cat_curso_publicacion_2", "faq_medios_pago"}
    assert [r.id for r in reply.recommendations] == ["cat_curso_publicacion_2"]


def test_gemini_grounded_rechaza_moneda_o_html_y_hace_fallback_local() -> None:
    def bad_handler(_: httpx.Request) -> httpx.Response:
        return _gemini_json_response(
            {
                "answer": "El curso cuesta 50 soles <script>alert(1)</script>",
                "source_ids": ["cat_curso_publicacion_2"],
                "recommended_ids": [],
                "intent": "training_info",
                "abstained": False,
            }
        )

    selector = GeminiSelector(
        SecretStr(KEY_TEST),
        "gemini-3.1-flash-lite",
        httpx.MockTransport(bad_handler),
        grounded=True,
    )
    engine_gem = make_engine(CATALOGO_RONDA2)
    engine_gem.gemini = selector
    engine_local = make_engine(CATALOGO_RONDA2)

    query = "Quiero saber si ofrecen algún taller especial para el viernes"
    assert engine_gem.chat(query).answer == engine_local.chat(query).answer
