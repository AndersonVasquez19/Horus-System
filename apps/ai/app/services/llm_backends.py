"""Transporte HTTP de cada proveedor de IA generativa (Gemini y Azure OpenAI).

`GeminiSelector` (services/gemini.py) conserva todo lo que no depende del proveedor: prompt, caché, límite por minuto,
pausas tras errores y las salvaguardas de texto y de evidencia. Aquí solo vive cómo se arma la petición de cada API y
cómo se lee su respuesta JSON estructurada. Ningún backend registra el contenido enviado ni recibido.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Protocol

import httpx
from pydantic import SecretStr

logger = logging.getLogger("horus_ai.llm")

TIMEOUT_STATUS = 408  # tiempo agotado (convención interna; no lo devuelve ningún proveedor)

# Palabras clave de JSON Schema que las salidas estructuradas estrictas de Azure OpenAI no garantizan. Se quitan del
# esquema enviado; el límite equivalente se vuelve a aplicar al validar la respuesta en GeminiSelector.
_AZURE_UNSUPPORTED_SCHEMA_KEYS = frozenset({"minItems", "maxItems", "minLength", "maxLength", "pattern", "format"})


class LlmBackend(Protocol):
    provider: str
    # Tope para abrir la conexión (DNS, TCP y TLS). El resto del plazo lo impone GeminiSelector.
    connect_timeout_seconds: float
    # Dirección que se pide SIN clave para abrir y mantener la conexión TLS (responde 404 al instante; no consume
    # tokens ni crédito). Así ningún visitante paga el tiempo de abrir la conexión.
    warmup_url: str

    def post_json(
        self,
        client: httpx.Client,
        model: str,
        *,
        system: str,
        user: str,
        schema: dict[str, object],
        max_output_tokens: int,
        temperature: float | None,
        max_bytes: int,
        deadline_seconds: float,
    ) -> tuple[dict[str, object] | None, int | None]:
        """Devuelve (objeto JSON, código HTTP). (None, código) si falla; código None si la respuesta no se pudo leer."""
        ...


def _stream_json(
    client: httpx.Client,
    url: str,
    *,
    headers: dict[str, str],
    body: dict[str, object],
    params: dict[str, str] | None,
    max_bytes: int,
    deadline_seconds: float,
) -> tuple[object | None, int | None]:
    started = time.monotonic()
    try:
        with client.stream("POST", url, headers=headers, params=params, json=body) as response:
            if response.status_code != 200:
                return None, response.status_code
            chunks = bytearray()
            for chunk in response.iter_bytes():
                chunks.extend(chunk)
                if len(chunks) > max_bytes:
                    return None, None
                if time.monotonic() - started > deadline_seconds:
                    return None, TIMEOUT_STATUS
        return json.loads(chunks), 200
    except httpx.TimeoutException:
        return None, TIMEOUT_STATUS
    except (httpx.HTTPError, ValueError) as exc:
        # Solo el tipo de error, nunca contenido: permite distinguir una conexión cortada de una respuesta ilegible.
        logger.info("llm.http outcome=error tipo=%s", type(exc).__name__)
        return None, None


def _thinking_config(model: str) -> dict[str, object] | None:
    """Configura pensamiento mínimo según la generación del modelo para mantener baja latencia."""
    lower = model.lower()
    if lower.startswith("gemini-3"):
        return {"thinkingLevel": "minimal" if "flash-lite" in lower else "low"}
    if lower.startswith("gemini-2.5"):
        return {"thinkingBudget": 0}
    return None


class GeminiBackend:
    provider = "gemini"
    connect_timeout_seconds = 0.5
    warmup_url = "https://generativelanguage.googleapis.com/"

    def __init__(self, key: SecretStr) -> None:
        self._key = key

    def post_json(
        self,
        client: httpx.Client,
        model: str,
        *,
        system: str,
        user: str,
        schema: dict[str, object],
        max_output_tokens: int,
        temperature: float | None,
        max_bytes: int,
        deadline_seconds: float,
    ) -> tuple[dict[str, object] | None, int | None]:
        gen_config: dict[str, object] = {
            "maxOutputTokens": max_output_tokens,
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
        }
        if temperature is not None:
            gen_config = {"temperature": temperature, **gen_config}
        thinking = _thinking_config(model)
        if thinking is not None:
            gen_config["thinkingConfig"] = thinking
        body: dict[str, object] = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": gen_config,
        }
        raw, status = _stream_json(
            client,
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": self._key.get_secret_value()},
            body=body,
            params=None,
            max_bytes=max_bytes,
            deadline_seconds=deadline_seconds,
        )
        if raw is None:
            return None, status
        try:
            candidate = raw["candidates"][0]  # type: ignore[index]
            if candidate.get("finishReason") != "STOP":
                return None, 200
            parts = candidate["content"]["parts"]
            if len(parts) != 1 or "text" not in parts[0] or not set(parts[0]) <= {"text", "thoughtSignature"}:
                return None, 200
            result = json.loads(parts[0]["text"])
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            return None, None
        return (result if isinstance(result, dict) else None), 200


def strict_schema(schema: object) -> object:
    """Copia del esquema sin las palabras clave que el modo estricto de Azure OpenAI no admite."""
    if isinstance(schema, dict):
        return {k: strict_schema(v) for k, v in schema.items() if k not in _AZURE_UNSUPPORTED_SCHEMA_KEYS}
    if isinstance(schema, list):
        return [strict_schema(v) for v in schema]
    return schema


class AzureOpenAIBackend:
    """Chat Completions de Azure OpenAI con salidas estructuradas estrictas (`response_format: json_schema`).

    `model` es el nombre de la implementación (deployment) en el recurso, no el del modelo. Microsoft no usa estos
    datos para entrenar modelos.
    """

    provider = "azure"
    # Medido el 03/12/2026 desde Cajamarca: abrir la conexión con North Central US tarda más de 0,5 s; con la conexión
    # ya abierta, una respuesta corta llega en ~0,8 s.
    connect_timeout_seconds = 1.5

    def __init__(self, endpoint: str, key: SecretStr, api_version: str) -> None:
        self._endpoint = endpoint.rstrip("/")
        self.warmup_url = f"{self._endpoint}/"
        self._key = key
        self._api_version = api_version

    def post_json(
        self,
        client: httpx.Client,
        model: str,
        *,
        system: str,
        user: str,
        schema: dict[str, object],
        max_output_tokens: int,
        temperature: float | None,
        max_bytes: int,
        deadline_seconds: float,
    ) -> tuple[dict[str, object] | None, int | None]:
        body: dict[str, object] = {
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "max_completion_tokens": max_output_tokens,
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "respuesta_horus", "strict": True, "schema": strict_schema(schema)},
            },
        }
        if temperature is not None:
            body["temperature"] = temperature
        raw, status = _stream_json(
            client,
            f"{self._endpoint}/openai/deployments/{model}/chat/completions",
            headers={"api-key": self._key.get_secret_value()},
            body=body,
            params={"api-version": self._api_version},
            max_bytes=max_bytes,
            deadline_seconds=deadline_seconds,
        )
        if raw is None:
            # 400 incluye el filtro de contenido de Azure sobre la entrada: se responde con el motor local.
            return None, status
        try:
            choice = raw["choices"][0]  # type: ignore[index]
            # «content_filter» (salida filtrada) o «length» (respuesta cortada): no hay JSON fiable.
            if choice.get("finish_reason") != "stop":
                return None, 200
            message = choice["message"]
            if message.get("refusal"):
                return None, 200
            content = message["content"]
            if not isinstance(content, str):
                return None, 200
            result = json.loads(content)
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            return None, None
        return (result if isinstance(result, dict) else None), 200
