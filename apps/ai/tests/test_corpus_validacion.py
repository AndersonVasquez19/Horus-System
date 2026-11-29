"""Corpus compartido con Laravel (`packages/contracts/horus-ai/validacion-salida.json`).

La misma lista la ejecuta `apps/api/tests/Feature/HorusCorpusValidacionTest.php` contra la compuerta completa de
Laravel: lo que el validador de Python acepta, Laravel también debe aceptarlo.
"""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import DATA_DIR
from app.services.gemini import GeminiSelector, grounded_rejection
from app.services.knowledge import KnowledgeBase

CORPUS = json.loads(
    (Path(__file__).parents[3] / "packages" / "contracts" / "horus-ai" / "validacion-salida.json").read_text(
        encoding="utf-8"
    )
)


@pytest.fixture(scope="module")
def base() -> KnowledgeBase:
    return KnowledgeBase.load(DATA_DIR / "knowledge.json", DATA_DIR / "intents.json")


@pytest.mark.parametrize("caso", CORPUS["casos"], ids=[c["id"] for c in CORPUS["casos"]])
def test_python_decide_lo_mismo_que_laravel(base: KnowledgeBase, caso: dict) -> None:
    fuentes = [base.get(i) for i in caso["fuentes"]]
    motivo = grounded_rejection(caso["texto"], fuentes, office_status="")
    assert (motivo is None) is caso["aceptar"], f"{caso['texto']!r}: motivo={motivo}"


@pytest.mark.parametrize("caso", CORPUS["abstencion"], ids=[c["intent"] for c in CORPUS["abstencion"]])
def test_python_descarta_abstenciones_que_laravel_rechazaria(base: KnowledgeBase, caso: dict) -> None:
    salida = {
        "answer": "Por ahora no tengo ese dato.",
        "source_ids": ["faq_comprobantes"],
        "recommended_ids": [],
        "intent": caso["intent"],
        "abstained": True,
    }

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps(salida)}]}}]},
        )

    selector = GeminiSelector(SecretStr("x" * 20), "gemini-3.1-flash-lite", httpx.MockTransport(handler), grounded=True)
    resultado = selector.respond("consulta sintética", [base.get("faq_comprobantes")], office_status="")
    selector.close()
    assert (resultado is not None) is caso["aceptar"]
