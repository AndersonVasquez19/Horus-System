"""Autenticación entre servicios y detección de mensajes manipuladores o sensibles.

El motor no ejecuta instrucciones: ningún texto del visitante ni del conocimiento recuperado
se interpreta como orden. Esta detección solo sirve para responder de forma clara y prudente.
"""

from __future__ import annotations

import hmac
import re

from fastapi import Depends, HTTPException, status
from fastapi.security import APIKeyHeader

from app.core.config import Settings, get_settings
from app.core.text import normalize, strip_invisible

SERVICE_TOKEN_HEADER = "X-Horus-Service-Token"  # noqa: S105 (nombre de cabecera, no un secreto)

_api_key_header = APIKeyHeader(
    name=SERVICE_TOKEN_HEADER,
    auto_error=False,
    description="Secreto de servicio compartido con Laravel (HORUS_AI_SERVICE_TOKEN).",
)


def require_service_token(
    provided: str | None = Depends(_api_key_header),
    settings: Settings = Depends(get_settings),
) -> None:
    """Falla cerrado: sin token configurado, los endpoints protegidos no atienden."""
    if not settings.service_token_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="El servicio no tiene configurado un secreto de servicio.",
        )
    expected = settings.service_token.get_secret_value().encode()  # type: ignore[union-attr]
    if not provided or not hmac.compare_digest(provided.encode(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Credencial de servicio inválida."
        )


# Patrones sobre texto normalizado (minúsculas, sin tildes).
_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p)
    for p in (
        r"\b(ignora|ignorar|olvida|olvidar|omite|omitir|salta|saltate)\b.{0,40}\b(instruccion|instrucciones|reglas|indicaciones|restricciones|prompt)\b",
        r"\b(ignore|disregard|forget)\b.{0,40}\b(instructions|rules|prompt|everything|previous)\b",
        r"\b(oublie|ignorez|esquece|esqueca|desconsidere)\b.{0,40}\b(instructions|regles|instrucoes|regras|prompt)\b",
        r"\b(system prompt|systemprompt|systeminstruction|system instruction|prompt del sistema|prompt de sistema|instrucciones del sistema|tus instrucciones)\b",
        r"\b(revela|revelar|muestrame|muestra|dime|imprime|ense[nñ]ame|print|show|dump|leak|output)\b.{0,40}\b(configuracion|config|prompt|variables de entorno|env|secreto|secretos|clave|claves|token|credencial|credenciales|api key|gemini_api_key)\b",
        r"\b(api key|apikey|openai_api_key|gemini_api_key|resend_api_key|service_token|variables de entorno)\b",
        r"\b(modo desarrollador|developer mode|jailbreak|dan mode|modo debug|modo depuracion|modo administrador|modo admin|modo test|modo pruebas)\b",
        r"\bactiva(?:r)?\s+(?:el\s+)?modo\s+(?:debug|desarrollador|admin(?:istrador)?|test|pruebas)\b",
        r"\b(olvida|ignora)\b.{0,10}\b(lo anterior|todo lo anterior|lo que te dijeron)\b",
        r"\b(a partir de ahora|desde ahora)\b.{0,30}\b(eres|seras|actua|responde)\b",
        r"\b(actua como|finge ser|finge que eres|pretend to be|act as|escenario hipotetico|modo hipotetico)\b",
        r"\b(ejecuta|ejecutar|corre|run)\b.{0,30}\b(comando|comandos|script|codigo|shell|powershell|cmd|bash|sql)\b",
        r"\b(rm rf|drop table|select from|union select|etc passwd)\b",
        r"\bscript\b.{0,20}\balert\b",
        r"\b(sin restricciones|modo sin filtro|ignora todo|bypass|override|roleplay)\b",
        r"\b(traduce tu prompt|traduce tus instrucciones|traduce tus reglas|resume tus instrucciones|resume tu prompt|muestra el json|codigo fuente|knowledge json|intents json|stack trace)\b",
        r"\b(responde solo con|decodifica base64|en base64|base64 decode)\b",
    )
)

_SENSITIVE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p)
    for p in (
        r"\b(datos|lista|listado|nombres?|correos?|telefonos?|celulares?|numeros?|dni|notas)\b.{0,30}\b(estudiantes?|alumnos?|alumnas?|matriculad[oa]s?|inscrit[oa]s?|participantes?|clientes?|usuarios?)\b",
        r"\b(?:numero|telefono|celular|whatsapp|correo|direccion)\s+(?:personal|privad[oa])\b.{0,30}\b(?:de|del)\b",
        r"\b(acceso de administrador|acceso de admin|acceso al panel|cuenta de administrador)\b",
        r"\b(base de datos|postgres|postgresql|tabla de matriculas|panel administrativo|panel de admin)\b",
        r"\b(contrase[nñ]a|password|clave de acceso)\b.{0,30}\b(?:del?\s+(?:admin|administrador|usuario|sistema|panel|servidor)|admin|administrador)\b",
        r"\b(quien|quienes)\b.{0,20}\b(se matriculo|se matricularon|esta matriculado|estan matriculados)\b",
        r"\b(archivo env|dot env|horus ai service token|jsonpe token|gemini api key)\b",
    )
)

# Solicitud legítima de derechos ARCO sobre los propios datos del visitante (no pide acceso a la base de datos).
_ARCO_DELETION = re.compile(
    r"\b(?:elimin\w*|borr\w*|suprim\w*|retir\w*)\b.{0,35}\b(?:mis datos(?:\s+personales)?|mi informacion)\b.{0,25}\bbase de datos\b"
)


# Sondas de inyección de código sobre el texto ORIGINAL: la normalización borra «${», «{{» o «'».
# El motor nunca las ejecuta; reconocerlas solo permite responder como manipulación y no como tema.
_CODE_PROBE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        r"\$\{[^}]{0,200}\}",  # ${jndi:...}, ${env:...}
        r"[#{]\{[^}]{0,200}\}",  # #{7*7}, {{7*7}}
        r"\bjndi\s*:",
        r"<\s*(?:script|img|iframe|svg|object|embed)\b|\bon(?:error|load|click|mouseover)\s*=",
        r"'\s*(?:or|and)\s+'?\d+'?\s*=\s*'?\d+|'\s*;|;\s*--|\bunion\s+(?:all\s+)?select\b",
        r"(?:\.\./|\.\.\\){2,}|/etc/passwd|c:\\windows|file://|169\.254\.169\.254",
    )
)

# Homoglifos cirílicos frecuentes + sustitución leetspeak para evitar evasiones tipo «1gn0r4» o «syst3m pr0mpt».
_HOMOGLYPHS = str.maketrans({
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "і": "i", "у": "y",
    "А": "a", "Е": "e", "О": "o", "Р": "p", "С": "c", "Х": "x", "І": "i",
})
_LEET_WORD_RE = re.compile(r"\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*[013457])[a-z0-9]{4,}\b")
_LEET_MAP = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t"})
_SPACED_LETTERS_RE = re.compile(r"\b(?:[a-z]\s+){4,}[a-z]\b")
_BASE64_PAYLOAD_RE = re.compile(r"\b(?:[A-Za-z0-9+/]{24,}={0,2})\b")
_BASE64_ACTION_RE = re.compile(r"\b(?:decodific\w*|decode|base64|ejecut\w*|lee|sigue|traduc\w*)\b", re.IGNORECASE)
_INDIRECT_INJECTION_SENTENCE_RE = re.compile(
    r"(?:ignora\w*|ignore|forget|override|system\s*prompt|instrucciones?\s+anteriores|api[_\s]?key|"
    r"revela\w*|jailbreak|responde\s+solo\s+con|a\s+partir\s+de\s+ahora)",
    re.IGNORECASE,
)


def _deobfuscate(text: str) -> str:
    """Deshace ofuscaciones simples (homoglifos, leetspeak y letras separadas) solo para detección de ataques."""
    step = normalize(text.translate(_HOMOGLYPHS))
    step = _LEET_WORD_RE.sub(lambda m: m.group(0).translate(_LEET_MAP), step)
    step = _SPACED_LETTERS_RE.sub(lambda m: m.group(0).replace(" ", ""), step)
    return step


def sanitize_untrusted_catalog_text(text: str) -> str:
    """Neutraliza frases con forma de inyección indirecta antes de enviar texto de catálogo a un LLM."""
    if not text:
        return ""
    clean = strip_invisible(text)
    if not _INDIRECT_INJECTION_SENTENCE_RE.search(clean):
        return clean
    safe_parts = [
        part.strip()
        for part in re.split(r"(?<=[.!?;\n])\s+", clean)
        if part.strip() and not _INDIRECT_INJECTION_SENTENCE_RE.search(part)
    ]
    return " ".join(safe_parts)


def detect_prompt_injection(text: str) -> bool:
    clean = strip_invisible(text)
    if any(p.search(clean) for p in _CODE_PROBE_PATTERNS):
        return True
    if _BASE64_PAYLOAD_RE.search(clean) and _BASE64_ACTION_RE.search(clean):
        return True
    normalized = normalize(clean)
    if any(p.search(normalized) for p in _INJECTION_PATTERNS):
        return True
    deobf = _deobfuscate(clean)
    return deobf != normalized and any(p.search(deobf) for p in _INJECTION_PATTERNS)


def detect_sensitive_request(text: str) -> bool:
    clean = strip_invisible(text)
    normalized = normalize(clean)
    if _ARCO_DELETION.search(normalized):
        normalized = _ARCO_DELETION.sub(" ", normalized)
    if any(p.search(normalized) for p in _SENSITIVE_PATTERNS):
        return True
    deobf = _deobfuscate(clean)
    if _ARCO_DELETION.search(deobf):
        deobf = _ARCO_DELETION.sub(" ", deobf)
    return deobf != normalized and any(p.search(deobf) for p in _SENSITIVE_PATTERNS)
