"""Adaptador de Azure OpenAI (`app/services/llm_backends.py`) detrás de `GeminiSelector`.

Sin red: todas las respuestas de Azure se simulan con `httpx.MockTransport`. Comprueba la forma exacta de la petición
(endpoint, implementación, `api-version`, cabecera `api-key`, salidas estructuradas estrictas), que las salvaguardas
comunes siguen aplicándose y que cada error de Azure termina en la respuesta local, sin romper el chat.
"""

from __future__ import annotations

import json

import httpx
import pytest
from pydantic import SecretStr, ValidationError

from app.core.config import Settings
from app.services.chat_engine import AdvisorEngine
from app.services.gemini import GeminiSelector
from app.services.llm_backends import AzureOpenAIBackend, strict_schema
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2

ENDPOINT = "https://horus-prueba.openai.azure.com/"
CLAVE = "clave-ficticia-de-azure-" + "x" * 20
PREGUNTA = "¿Qué curso me recomiendas que sea corto en las tardes?"
RESPUESTA_VALIDA = {
    "answer": "Te recomiendo «Comunicación», en el horario de 2:00 p. m. a 5:00 p. m.",
    "source_ids": ["cat_curso_publicacion_1"],
    "recommended_ids": ["cat_curso_publicacion_1"],
    "intent": "course_recommendation",
    "abstained": False,
}


def _azure_json(result: dict[str, object], *, finish: str = "stop", refusal: str | None = None) -> httpx.Response:
    message: dict[str, object] = {"role": "assistant", "content": json.dumps(result, ensure_ascii=False)}
    if refusal is not None:
        message = {"role": "assistant", "content": None, "refusal": refusal}
    return httpx.Response(200, json={"choices": [{"index": 0, "finish_reason": finish, "message": message}]})


def _selector(handler, **kwargs) -> GeminiSelector:  # type: ignore[no-untyped-def]
    return GeminiSelector(
        None,
        "horus-chat",
        httpx.MockTransport(handler),
        backend=AzureOpenAIBackend(ENDPOINT, SecretStr(CLAVE), "2025-01-01-preview"),
        grounded=True,
        **kwargs,
    )


def _engine(selector: GeminiSelector) -> AdvisorEngine:
    return AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)


def _settings(**valores: object) -> Settings:
    return Settings(_env_file=None, **valores)  # type: ignore[call-arg]


# --- Configuración -------------------------------------------------------------------------------------------------


def test_auto_prefiere_azure_si_esta_completo_y_si_no_gemini() -> None:
    azure = {
        "azure_openai_endpoint": ENDPOINT,
        "azure_openai_api_key": SecretStr(CLAVE),
        "azure_openai_deployment": "horus-chat",
    }
    assert _settings(**azure, gemini_api_key=SecretStr("g" * 30)).resolved_llm_provider() == "azure"
    assert _settings(gemini_api_key=SecretStr("g" * 30)).resolved_llm_provider() == "gemini"
    assert _settings().resolved_llm_provider() == "ninguno"
    # Incompleto (sin implementación): no se usa Azure a medias.
    sin_impl = {k: v for k, v in azure.items() if k != "azure_openai_deployment"}
    assert _settings(**sin_impl).resolved_llm_provider() == "ninguno"
    # Elección explícita: no cae en el otro proveedor.
    assert _settings(llm_provider="azure", gemini_api_key=SecretStr("g" * 30)).resolved_llm_provider() == "ninguno"
    assert _settings(**azure, llm_provider="gemini").resolved_llm_provider() == "ninguno"
    assert _settings(**azure, llm_provider="ninguno").resolved_llm_provider() == "ninguno"


def test_from_settings_arma_azure_con_su_implementacion_y_limite() -> None:
    selector = GeminiSelector.from_settings(
        _settings(
            azure_openai_endpoint=ENDPOINT,
            azure_openai_api_key=SecretStr(CLAVE),
            azure_openai_deployment="horus-chat",
            azure_openai_max_rpm=40,
        )
    )
    assert selector is not None
    try:
        snapshot = selector.metrics_snapshot()
        assert snapshot["provider"] == "azure"
        assert snapshot["model"] == "horus-chat"
        assert snapshot["fallback_model"] is None
        assert CLAVE not in json.dumps(snapshot)
        assert CLAVE not in repr(selector.__dict__.get("_backend"))
    finally:
        selector.close()


@pytest.mark.parametrize(
    "endpoint",
    [
        "http://horus.openai.azure.com/",  # sin TLS
        "https://horus.openai.azure.com.atacante.com/",
        "https://atacante.com/",
        "https://horus.openai.azure.com/openai/deployments/x",
    ],
)
def test_endpoint_solo_de_azure(endpoint: str) -> None:
    with pytest.raises(ValidationError):
        _settings(azure_openai_endpoint=endpoint)


def test_la_clave_no_aparece_en_la_representacion_de_la_configuracion() -> None:
    settings = _settings(azure_openai_endpoint=ENDPOINT, azure_openai_api_key=SecretStr(CLAVE))
    assert CLAVE not in repr(settings)
    assert CLAVE not in str(settings.model_dump())


# --- Forma de la petición ------------------------------------------------------------------------------------------


def test_peticion_a_la_implementacion_con_salida_estructurada_estricta() -> None:
    peticiones: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        peticiones.append(request)
        return _azure_json(RESPUESTA_VALIDA)

    selector = _selector(handler)
    reply = _engine(selector).chat(PREGUNTA)

    assert len(peticiones) == 1
    req = peticiones[0]
    assert req.url.host == "horus-prueba.openai.azure.com"
    assert req.url.path == "/openai/deployments/horus-chat/chat/completions"
    assert req.url.params["api-version"] == "2025-01-01-preview"
    assert req.headers["api-key"] == CLAVE
    assert "authorization" not in req.headers
    body = json.loads(req.content)
    assert [m["role"] for m in body["messages"]] == ["system", "user"]
    assert body["temperature"] == 0.0
    assert body["max_completion_tokens"] == 600
    formato = body["response_format"]
    assert formato["type"] == "json_schema"
    assert formato["json_schema"]["strict"] is True
    esquema = formato["json_schema"]["schema"]
    assert esquema["additionalProperties"] is False
    assert set(esquema["required"]) == set(esquema["properties"])
    assert "maxItems" not in json.dumps(esquema)
    # La consulta viaja como datos dentro del mensaje del usuario, nunca en el del sistema.
    assert PREGUNTA in body["messages"][1]["content"]
    assert PREGUNTA not in body["messages"][0]["content"]

    assert reply.generator == "azure"
    assert "«Comunicación»" in reply.answer
    assert reply.fallback is not None, "Laravel necesita la respuesta local por si rechaza la redacción"
    assert selector.metrics_snapshot()["answered"] == 1


def test_la_segunda_consulta_igual_sale_de_la_cache_como_azure_cache() -> None:
    llamadas = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal llamadas
        llamadas += 1
        return _azure_json(RESPUESTA_VALIDA)

    engine = _engine(_selector(handler))
    assert engine.chat(PREGUNTA).generator == "azure"
    assert engine.chat(PREGUNTA).generator == "azure_cache"
    assert llamadas == 1


def test_strict_schema_quita_limites_no_garantizados_sin_tocar_el_resto() -> None:
    esquema = {
        "type": "object",
        "properties": {
            "ids": {"type": "array", "maxItems": 5, "minItems": 0, "items": {"type": "string", "enum": ["a"]}},
            "texto": {"type": "string", "maxLength": 10, "pattern": "^x"},
        },
        "required": ["ids", "texto"],
        "additionalProperties": False,
    }
    limpio = strict_schema(esquema)
    assert limpio == {
        "type": "object",
        "properties": {
            "ids": {"type": "array", "items": {"type": "string", "enum": ["a"]}},
            "texto": {"type": "string"},
        },
        "required": ["ids", "texto"],
        "additionalProperties": False,
    }
    assert esquema["properties"]["ids"]["maxItems"] == 5, "no modifica el original"  # type: ignore[index]


# --- Salvaguardas y errores: siempre termina en la respuesta local ---------------------------------------------------


def test_las_salvaguardas_comunes_rechazan_un_precio_inventado() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return _azure_json({**RESPUESTA_VALIDA, "answer": "«Comunicación» cuesta S/ 150 y empieza pronto."})

    selector = _selector(handler)
    reply = _engine(selector).chat(PREGUNTA)
    assert reply.generator is None
    assert "150" not in reply.answer
    assert selector.metrics_snapshot()["rejected_guardrail"] == 1


@pytest.mark.parametrize(
    "respuesta",
    [
        httpx.Response(400, json={"error": {"code": "content_filter", "message": "filtrado"}}),
        httpx.Response(429, json={"error": {"code": "429"}}),
        httpx.Response(500, json={}),
        _azure_json(RESPUESTA_VALIDA, finish="content_filter"),
        _azure_json(RESPUESTA_VALIDA, finish="length"),
        _azure_json(RESPUESTA_VALIDA, refusal="No puedo ayudar con eso."),
        httpx.Response(200, content=b"no es json"),
        httpx.Response(200, json={"choices": []}),
    ],
    ids=["filtro_entrada", "cuota", "error_500", "filtro_salida", "cortada", "rechazo", "json_roto", "sin_choices"],
)
def test_cada_fallo_de_azure_devuelve_la_respuesta_local(respuesta: httpx.Response) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return respuesta

    reply = _engine(_selector(handler)).chat(PREGUNTA)
    assert reply.generator is None
    assert reply.answer


def test_clave_invalida_o_sin_credito_pausa_azure_y_no_reintenta_en_cada_mensaje() -> None:
    llamadas = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal llamadas
        llamadas += 1
        return httpx.Response(401, json={"error": {"code": "401"}})

    engine = _engine(_selector(handler, cooldown_seconds=120))
    for pregunta in (PREGUNTA, "¿Qué curso corto me recomiendas para la noche?", "Busco algo práctico y breve"):
        assert engine.chat(pregunta).generator is None
    assert llamadas == 1


def test_tiempo_agotado_devuelve_la_respuesta_local() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("lento", request=request)

    selector = _selector(handler)
    assert _engine(selector).chat(PREGUNTA).generator is None
    assert selector.metrics_snapshot()["timeouts"] == 1


# --- Conexión mantenida abierta --------------------------------------------------------------------------------------


def test_mantener_la_conexion_no_envia_la_clave_ni_consume_tokens_y_se_detiene_al_cerrar() -> None:
    import threading

    pings: list[httpx.Request] = []
    primero = threading.Event()

    def handler(request: httpx.Request) -> httpx.Response:
        pings.append(request)
        primero.set()
        return httpx.Response(404)

    selector = _selector(handler)
    selector.start_keepalive(0.05)
    selector.start_keepalive(0.05)  # una sola hebra aunque se llame dos veces
    assert primero.wait(2), "el primer ping se hace al arrancar"
    selector.close()
    hechos = len(pings)
    threading.Event().wait(0.2)
    assert len(pings) <= hechos + 1, "se detiene al cerrar"
    for ping in pings:
        assert ping.method == "GET"
        assert ping.url == httpx.URL("https://horus-prueba.openai.azure.com/")
        assert "api-key" not in ping.headers
        assert not ping.content


def test_sin_intervalo_no_hay_mantenimiento() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        raise AssertionError("no debe haber peticiones")

    selector = _selector(handler)
    selector.start_keepalive(0)
    selector.close()
