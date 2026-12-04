"""El conjunto de evaluación debe seguir ejerciendo a Gemini; se comprueba sin red (transporte simulado)."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import httpx
from pydantic import SecretStr

from app.services.gemini import GeminiSelector, sent_sources
from scripts import evaluar_gemini
from scripts.evaluar_gemini import evaluar, resumen
from tests.test_ronda2_jurado import KEY_TEST, _gemini_json_response


def test_el_conjunto_llega_a_gemini_y_sin_red_no_hay_redacciones() -> None:
    filas = evaluar(real=False)
    assert 30 <= len(filas) <= 40
    assert [f["texto"] for f in filas if not f["llamo"]] == []
    assert not any(f["generativa"] for f in filas)
    assert not any(f["sospechas"] for f in filas)
    assert not any("borrador" in f for f in filas)


def _evaluar_con_redaccion(monkeypatch, tmp_path: Path, texto: str) -> list[dict]:
    def crear(_real: bool) -> GeminiSelector:
        def handler(request: httpx.Request) -> httpx.Response:
            cuerpo = json.loads(request.content)
            fuentes = sent_sources(cuerpo["systemInstruction"]["parts"][0]["text"])
            return _gemini_json_response({
                "answer": texto, "source_ids": [fuentes[0]["id"]], "recommended_ids": [],
                "intent": "faq", "abstained": False,
            })

        return GeminiSelector(
            SecretStr(KEY_TEST), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True,
            cache_ttl_seconds=0,
        )

    monkeypatch.setattr(evaluar_gemini, "crear_selector", crear)
    casos = tmp_path / "casos.json"
    casos.write_text(json.dumps({
        "casos": [{"tema": "ambigua", "texto": "¿Qué pasa si llego tarde a una sesión?", "esperado": ["NO_DATO"]}],
        "conversaciones": [],
    }), encoding="utf-8")
    return evaluar(real=False, archivo=casos)


def test_una_redaccion_descartada_se_guarda_con_su_motivo(monkeypatch, tmp_path: Path) -> None:
    nivel = logging.getLogger("horus_ai.gemini").level
    filas = _evaluar_con_redaccion(monkeypatch, tmp_path, "Atendemos dentro de 987 turnos.")
    assert filas[0]["generativa"] is False
    assert filas[0]["borrador"]["answer"] == "Atendemos dentro de 987 turnos."
    assert filas[0]["borrador"]["intent"] == "faq" and filas[0]["borrador"]["source_ids"]
    assert filas[0]["subcausas"] == ["cifra_sin_evidencia"]
    assert "subcausas: cifra_sin_evidencia 1" in resumen(filas, True)
    assert logging.getLogger("horus_ai.gemini").level == nivel
    assert not logging.getLogger("horus_ai.gemini").handlers


def test_una_redaccion_aceptada_no_guarda_borrador(monkeypatch, tmp_path: Path) -> None:
    filas = _evaluar_con_redaccion(monkeypatch, tmp_path, "Un asesor puede ayudarte por WhatsApp.")
    assert filas[0]["generativa"] is True
    assert "borrador" not in filas[0] and filas[0]["subcausas"] == []
