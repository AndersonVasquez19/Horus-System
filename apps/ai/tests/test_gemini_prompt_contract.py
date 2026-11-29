"""Pruebas de contrato del Prompt v2 de Gemini (`app/services/prompts.py`).

Asegura que el `system_text` v2:
- cubre todas las guardas de Laravel, `test_redaccion_clara` y renderizado en texto plano;
- nunca escribe canales literales fuera de `PublicContact`;
- limpia Markdown accidental sin corromper datos ni enlaces oficiales;
- rechaza rutas del sitio y meta-frases prohibidas en `_validate_grounded_text`;
- expone `prompt_version` en `/api/v1/metrics` y en la clave de caché de Gemini.
"""

from __future__ import annotations

import httpx
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app
from app.services.chat_engine import AdvisorEngine
from app.services.contact import PublicContact
from app.services.gemini import GeminiSelector, _validate_grounded_text
from app.services.prompts import (
    PROMPT_VERSION,
    build_grounded_system_prompt,
    strip_accidental_markdown,
)
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2, KEY_TEST, _gemini_json_response


def test_prompt_v2_contiene_las_6_secciones_y_guardas_criticas() -> None:
    contact = PublicContact.from_mapping(None)
    prompt = build_grounded_system_prompt(contact, include_examples=True)
    for tag in (
        "<ROL_Y_ESTILO>",
        "<ALCANCE_DE_HORUS>",
        "<REGLAS_DE_EVIDENCIA_Y_SEGURIDAD>",
        "<ANTI_RECHAZO_REDACCION>",
        "<TARJETAS_Y_CONSULTAS_MIXTAS>",
        "<CALIBRACION_BREVE>",
    ):
        assert tag in prompt
    assert "Markdown" in prompt
    assert "cupos" in prompt
    assert contact.phone in prompt
    assert contact.email in prompt
    assert "recommended_ids" in prompt

    compact = build_grounded_system_prompt(contact, include_examples=False)
    assert "<CALIBRACION_BREVE>" not in compact
    assert len(compact) < len(prompt)


def test_strip_accidental_markdown_limpia_formato_sin_danar_contenido() -> None:
    raw = "## Recomendación\nTe recomiendo **«Comunicación»** (`2 semanas`) en modalidad *presencial*. Ver [cursos](/educacion/cursos)."
    cleaned = strip_accidental_markdown(raw)
    assert "**" not in cleaned
    assert "`" not in cleaned
    assert "##" not in cleaned
    assert "/educacion/cursos" not in cleaned
    assert "«Comunicación»" in cleaned
    assert "2 semanas" in cleaned
    assert "presencial" in cleaned


def test_validate_grounded_text_rechaza_rutas_y_metafrases() -> None:
    assert not _validate_grounded_text("Revisa los cursos en /educacion/cursos.")
    assert not _validate_grounded_text("Consulta nuestra política en /legales/politicas-devolucion.")
    assert not _validate_grounded_text("Según la web, atendemos de lunes a viernes.")
    assert not _validate_grounded_text("Según las fuentes, el curso es virtual.")
    assert not _validate_grounded_text("Fuente: Horario de atención.")
    assert _validate_grounded_text("«Matemática» se dicta en modalidad virtual en el horario de 3:00 p. m. a 5:00 p. m.")


def test_gemini_limpia_markdown_accidental_antes_de_devolver_respuesta() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return _gemini_json_response({
            "answer": "Te recomiendo **«Comunicación»**, con duración de `2 semanas` en el horario de 2:00 p. m. a 5:00 p. m.",
            "source_ids": ["cat_curso_publicacion_1"],
            "recommended_ids": ["cat_curso_publicacion_1"],
            "intent": "course_recommendation",
            "abstained": False,
        })

    selector = GeminiSelector(SecretStr(KEY_TEST), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True)
    engine = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)
    reply = engine.chat("¿Qué curso me recomiendas que sea corto en las tardes?")
    assert "**" not in reply.answer
    assert "`" not in reply.answer
    assert "«Comunicación»" in reply.answer
    assert selector.metrics_snapshot()["prompt_version"] == PROMPT_VERSION
    assert selector.metrics_snapshot()["answered"] == 1


def test_metrics_endpoint_expone_prompt_version() -> None:
    token = "t" * 40
    app = create_app(Settings(service_token=SecretStr(token)))
    with TestClient(app) as client:
        res = client.get("/api/v1/metrics", headers={"X-Horus-Service-Token": token})
        assert res.status_code == 200
        assert res.json()["prompt_version"] == PROMPT_VERSION
