"""Configuración del servicio (variables de entorno con prefijo HORUS_AI_)."""

from __future__ import annotations

import ipaddress
import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"

MIN_SERVICE_TOKEN_LENGTH = 32

# Nombre de host DNS (etiquetas alfanuméricas con guiones, separadas por puntos). Sin «*», puertos ni esquemas.
_HOSTNAME = re.compile(
    r"(?i)(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*"
)


def _is_loopback(host: str) -> bool:
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="HORUS_AI_",
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        # Variables ajenas (OPENAI_API_KEY, RESEND_API_KEY, DB_*) se ignoran: este servicio no las usa.
        extra="ignore",
        hide_input_in_errors=True,
    )

    app_name: str = "Horus AI Advisor"
    host: str = "127.0.0.1"
    port: int = Field(default=8001, ge=1, le=65535)
    allow_non_loopback: bool = False
    # Nombres de host adicionales aceptados por TrustedHostMiddleware, separados por comas (p. ej. el dominio
    # privado de Railway). Vacío = solo 127.0.0.1/localhost. Sin comodines: conserva la protección frente a DNS
    # rebinding. Solo surte efecto con HORUS_AI_ALLOW_NON_LOOPBACK=true.
    extra_allowed_hosts: str = ""

    service_token: SecretStr | None = None

    gemini_api_key: SecretStr | None = Field(
        default=None, validation_alias=AliasChoices("GEMINI_API_KEY", "gemini_api_key"), repr=False
    )
    gemini_model: str = Field(
        default="gemini-3.5-flash-lite",
        validation_alias=AliasChoices("GEMINI_MODEL", "gemini_model"),
        pattern=r"^gemini-[a-z0-9][a-z0-9._-]{0,62}$",
    )
    gemini_fallback_model: str | None = Field(
        default="gemini-3.1-flash-lite",
        validation_alias=AliasChoices("GEMINI_FALLBACK_MODEL", "gemini_fallback_model"),
        pattern=r"^gemini-[a-z0-9][a-z0-9._-]{0,62}$",
    )
    gemini_grounded_enabled: bool = Field(
        default=True,
        validation_alias=AliasChoices("GEMINI_GROUNDED_ENABLED", "gemini_grounded_enabled"),
    )
    gemini_mode: Literal["gemini_first", "selective"] = Field(
        default="selective",
        validation_alias=AliasChoices("GEMINI_MODE", "gemini_mode"),
    )
    gemini_full_context: bool = Field(
        default=True,
        validation_alias=AliasChoices("GEMINI_FULL_CONTEXT", "gemini_full_context"),
    )
    gemini_max_sources: int = Field(
        default=60,
        ge=10,
        le=120,
        validation_alias=AliasChoices("GEMINI_MAX_SOURCES", "gemini_max_sources"),
    )
    # Debe caber en el presupuesto de Laravel (HORUS_ADVISOR_TIMEOUT, 4,5 s), que incluye /ready y el motor local.
    gemini_total_timeout_seconds: float = Field(
        default=3.8,
        gt=0.5,
        le=10.0,
        validation_alias=AliasChoices("GEMINI_TOTAL_TIMEOUT_SECONDS", "gemini_total_timeout_seconds"),
    )
    gemini_cooldown_seconds: int = Field(
        default=120,
        ge=0,
        le=3600,
        validation_alias=AliasChoices("GEMINI_COOLDOWN_SECONDS", "gemini_cooldown_seconds"),
    )
    gemini_max_rpm: int = Field(
        default=15,
        ge=1,
        le=120,
        validation_alias=AliasChoices("GEMINI_MAX_RPM", "gemini_max_rpm"),
    )
    gemini_cache_ttl_seconds: int = Field(
        default=900,
        ge=0,
        le=3600,
        validation_alias=AliasChoices("GEMINI_CACHE_TTL_SECONDS", "gemini_cache_ttl_seconds"),
    )
    gemini_cache_max_entries: int = Field(
        default=512,
        ge=0,
        le=2048,
        validation_alias=AliasChoices("GEMINI_CACHE_MAX_ENTRIES", "gemini_cache_max_entries"),
    )

    # Proveedor de IA generativa: «auto» usa Azure OpenAI si está configurado; si no, Gemini si hay clave; si no, ninguno.
    # Las variables GEMINI_GROUNDED_ENABLED, GEMINI_MODE, GEMINI_FULL_CONTEXT, GEMINI_MAX_SOURCES, los tiempos, la
    # pausa y la caché GEMINI_* se aplican al proveedor activo, sea cual sea.
    llm_provider: Literal["auto", "azure", "gemini", "ninguno"] = "auto"

    # Azure OpenAI. La clave solo vive en el entorno de este servicio (nunca en Laravel ni en el navegador). El endpoint
    # se limita a dominios de Azure para que una mala configuración no envíe la clave a otro sitio.
    azure_openai_endpoint: str | None = Field(
        default=None,
        validation_alias=AliasChoices("AZURE_OPENAI_ENDPOINT", "azure_openai_endpoint"),
        pattern=r"^https://[a-z0-9][a-z0-9-]{0,62}\.(?:openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)/?$",
    )
    azure_openai_api_key: SecretStr | None = Field(
        default=None, validation_alias=AliasChoices("AZURE_OPENAI_API_KEY", "azure_openai_api_key"), repr=False
    )
    # Nombre de la implementación (deployment) en el recurso, no el del modelo.
    azure_openai_deployment: str | None = Field(
        default=None,
        validation_alias=AliasChoices("AZURE_OPENAI_DEPLOYMENT", "azure_openai_deployment"),
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$",
    )
    azure_openai_fallback_deployment: str | None = Field(
        default=None,
        validation_alias=AliasChoices("AZURE_OPENAI_FALLBACK_DEPLOYMENT", "azure_openai_fallback_deployment"),
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$",
    )
    azure_openai_api_version: str = Field(
        default="2025-01-01-preview",
        validation_alias=AliasChoices("AZURE_OPENAI_API_VERSION", "azure_openai_api_version"),
        pattern=r"^\d{4}-\d{2}-\d{2}(?:-preview)?$",
    )
    # Por debajo del límite de la implementación en Azure (60 solicitudes por minuto) para no recibir 429.
    azure_openai_max_rpm: int = Field(
        default=50,
        ge=1,
        le=600,
        validation_alias=AliasChoices("AZURE_OPENAI_MAX_RPM", "azure_openai_max_rpm"),
    )

    # Fase 3 del plan del chatbot: la IA interpreta cada pregunta que el motor respondería solo y elige la ficha
    # verificada que la responde; la respuesta se arma con el texto de esa ficha (la IA no escribe nada visible).
    llm_interpreter_enabled: bool = False
    # Plazo de la interpretación. 4 s cubren la primera consulta tras una pausa, cuando Azure ya descartó la caché de
    # prompts (decisión del propietario, 04/12/2026: más plazo antes que pagar por mantener la caché caliente).
    llm_interpreter_timeout_seconds: float = Field(default=4.0, gt=0.3, le=5.0)
    # Presupuesto de IA de una consulta cuando el intérprete y la redacción van seguidos. Debe caber en
    # HORUS_AI_REQUEST_TIMEOUT_SECONDS (6 s) y este en HORUS_ADVISOR_TIMEOUT de Laravel (6,5 s).
    llm_budget_seconds: float = Field(default=5.0, gt=1.0, le=8.0)

    # Cada cuántos segundos se renueva la conexión con el proveedor de IA (sin clave ni costo). 0 = desactivado.
    llm_keepalive_seconds: float = Field(default=40.0, ge=0, le=85)

    def resolved_llm_provider(self) -> Literal["azure", "gemini", "ninguno"]:
        def _set(secret: SecretStr | None) -> bool:
            return secret is not None and bool(secret.get_secret_value().strip())

        azure_ready = bool(self.azure_openai_endpoint and self.azure_openai_deployment) and _set(self.azure_openai_api_key)
        gemini_ready = _set(self.gemini_api_key)
        if self.llm_provider == "azure":
            return "azure" if azure_ready else "ninguno"
        if self.llm_provider == "gemini":
            return "gemini" if gemini_ready else "ninguno"
        if self.llm_provider == "ninguno":
            return "ninguno"
        return "azure" if azure_ready else ("gemini" if gemini_ready else "ninguno")

    knowledge_path: Path = DATA_DIR / "knowledge.json"
    intents_path: Path = DATA_DIR / "intents.json"

    # Catálogo público exportado por Laravel (futuro). Desactivado por defecto.
    catalog_path: Path | None = None
    catalog_signing_key: SecretStr | None = None
    catalog_allow_unsigned: bool = False  # solo para pruebas locales con datos ficticios
    max_catalog_bytes: int = Field(default=1_048_576, ge=4096, le=8_388_608)

    # Clasificador de respaldo (app/services/intent_classifier.py): solo actúa cuando el motor iba a pedir aclaración.
    classifier_enabled: bool = False
    classifier_path: Path = DATA_DIR / "clasificador.json"

    semantic_enabled: bool = False
    semantic_model_name: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    semantic_model_dir: Path = PROJECT_ROOT / "models" / "paraphrase-multilingual-MiniLM-L12-v2"
    semantic_query_prefix: str = ""
    semantic_passage_prefix: str = ""
    ml_threads: int = Field(default=2, ge=1, le=16)
    # Caché opcional de vectores de pasajes públicos (no consultas). Vacío = desactivada.
    semantic_cache_dir: Path | None = None

    max_message_chars: int = Field(default=2000, ge=1, le=4000)
    max_history_items: int = Field(default=10, ge=0, le=30)
    max_body_bytes: int = Field(default=32768, ge=1024, le=262144)
    request_timeout_seconds: float = Field(default=6.0, gt=0, le=30)
    max_concurrent_requests: int = Field(default=4, ge=1, le=64)

    log_level: str = "INFO"

    @field_validator("catalog_path", "catalog_signing_key", "semantic_cache_dir", "gemini_fallback_model", mode="before")
    @classmethod
    def _empty_is_none(cls, value: object) -> object:
        return (
            None if isinstance(value, str) and not value.strip() else value
        )  # "HORUS_AI_CATALOG_PATH=" = sin catálogo

    @field_validator(
        "semantic_model_dir",
        "knowledge_path",
        "intents_path",
        "classifier_path",
        "catalog_path",
        "semantic_cache_dir",
        mode="after",
    )
    @classmethod
    def _resolve_relative(cls, value: Path | None) -> Path | None:
        if value is None:
            return None
        return value if value.is_absolute() else (PROJECT_ROOT / value).resolve()

    @property
    def catalog_key(self) -> str | None:
        key = self.catalog_signing_key.get_secret_value() if self.catalog_signing_key else ""
        return key if len(key) >= MIN_SERVICE_TOKEN_LENGTH else None

    @model_validator(mode="after")
    def _enforce_loopback(self) -> Settings:
        if not self.allow_non_loopback and not _is_loopback(self.host):
            raise ValueError("HORUS_AI_HOST debe ser una dirección loopback (127.0.0.1) en esta fase.")
        return self

    @field_validator("extra_allowed_hosts", mode="after")
    @classmethod
    def _validate_extra_hosts(cls, value: str) -> str:
        for host in (h.strip() for h in value.split(",")):
            if host and not _HOSTNAME.fullmatch(host):
                raise ValueError(
                    "HORUS_AI_EXTRA_ALLOWED_HOSTS solo admite nombres de host, sin comodines ni puertos."
                )
        return value

    @property
    def allowed_hosts(self) -> list[str]:
        base = ["127.0.0.1", "localhost", "testserver"]
        if not self.allow_non_loopback:
            return base
        extras = [h.strip().lower() for h in self.extra_allowed_hosts.split(",") if h.strip()]
        return base + [h for h in extras if h not in base]

    @property
    def service_token_configured(self) -> bool:
        token = self.service_token.get_secret_value() if self.service_token else ""
        return len(token) >= MIN_SERVICE_TOKEN_LENGTH


@lru_cache
def get_settings() -> Settings:
    return Settings()
