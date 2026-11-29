"""Evaluador determinista del horario oficial de atención de Horus Group SRL (hora de Cajamarca, UTC-5).

Responde con exactitud («Sí» / «No») preguntas concretas sobre si la sede está abierta ahorita, hoy,
mañana o en un día y hora específicos, sin adivinar y usando solo datos verificados de `horario_atencion`.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from app.core.text import normalize

# Cajamarca / Perú: UTC-5 todo el año (sin horario de verano).
LIMA = timezone(timedelta(hours=-5))

SCHEDULE_LINE = (
    "Nuestro horario de atención es de lunes a viernes de 9:00 a. m. a 1:00 p. m. "
    "y de 3:00 p. m. a 6:00 p. m., y los sábados de 9:00 a. m. a 1:00 p. m. "
    "(los domingos no atendemos)."
)

_DAY_INDEX: dict[str, int] = {
    "lunes": 0,
    "martes": 1,
    "miercoles": 2,
    "jueves": 3,
    "viernes": 4,
    "sabado": 5,
    "sabados": 5,
    "domingo": 6,
    "domingos": 6,
}

_DAY_NAMES = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")

_OPEN_NOW_RE = re.compile(
    r"\b(?:estan|esta)\s+(?:abiertos?|atendiendo)\s*(?:ahorita|ahora|en este momento)?\b"
    r"|\b(?:atienden|abren)\s+(?:ahorita|ahora|en este momento)\b"
    r"|\b(?:abierto|abiertos)\s+(?:ahorita|ahora)\b"
)
_TODAY_RE = re.compile(r"\bhoy\b")
_TOMORROW_RE = re.compile(r"\bma[nñ]ana\b(?!\s+(?:de|en|por))")
_OFFICE_CUE_RE = re.compile(
    r"\b(?:atienden|atencion|abren|abiertos?|cierran|cerrados?|puedo ir|ir a|acercarme|pasar por|oficina|sede|local)\b"
)
_OFFICE_QUESTION_RE = re.compile(
    r"\b(?:atienden|atencion|abren|abiertos?|cierran|cerrados?|puedo ir|horario|horarios|hasta que hora|a que hora)\b"
)
_CLOSING_COURTESY_RE = re.compile(r"\b(?:gracias|muchas gracias|chau|adios|hasta luego)\b")
_COURSE_GUARD_RE = re.compile(
    r"\b(?:curso|cursos|clase|clases|taller|talleres|capacitacion|capacitaciones|diplomado|"
    r"matematica|comunicacion|ciencias sociales|estudiar|llevar)\b"
)
_SPECIFIC_HOUR_RE = re.compile(
    r"\b(?:a las?|hasta las?|desde las?)\s*(\d{1,2})(?::(\d{2}))?\s*"
    r"(?:(am|pm)\b|de la (ma[nñ]ana|tarde|noche)\b)?"
)


def _is_open_at(weekday: int, minutes: int) -> bool:
    """Devuelve True si la sede atiende ese día (0=lunes..6=domingo) a ese minuto del día."""
    if weekday == 6:
        return False
    if weekday == 5:
        return 9 * 60 <= minutes < 13 * 60
    return (9 * 60 <= minutes < 13 * 60) or (15 * 60 <= minutes < 18 * 60)


def _parse_hour_24(match: re.Match[str]) -> int | None:
    hour = int(match.group(1))
    if hour > 23:
        return None
    meridiem = match.group(3)
    period = match.group(4)
    if meridiem == "pm" or period in {"tarde", "noche"}:
        if 1 <= hour < 12:
            hour += 12
    elif meridiem == "am" or period in {"manana", "mañana"}:
        if hour == 12:
            hour = 0
    elif 1 <= hour <= 7:
        # En español peruano «a las 2» o «hasta las 8» en horario comercial suele referirse a la tarde/noche.
        hour += 12
    return hour


def current_office_status(now: datetime | None = None) -> str:
    """Resumen verificado del estado actual de la sede en Cajamarca para contexto del asistente."""
    current = (now or datetime.now(LIMA)).astimezone(LIMA)
    day_label = _DAY_NAMES[current.weekday()]
    is_open = _is_open_at(current.weekday(), current.hour * 60 + current.minute)
    state = "abierto actualmente" if is_open else "cerrado actualmente"
    return f"Hoy es {day_label} en Cajamarca ({state}). {SCHEDULE_LINE}"


def evaluate_office_hours_query(message: str, now: datetime | None = None) -> str | None:
    """Evalúa preguntas concretas sobre atención hoy/mañana/ahora o en un día/hora específico.

    Devuelve la respuesta exacta en español o None si la consulta no es una pregunta concreta
    sobre disponibilidad de la sede.
    """
    norm = normalize(message)
    if _COURSE_GUARD_RE.search(norm):
        return None

    current = (now or datetime.now(LIMA)).astimezone(LIMA)
    now_minutes = current.hour * 60 + current.minute

    # 1. «¿Están abiertos ahorita?» / «¿Atienden ahora?»
    if _OPEN_NOW_RE.search(norm) and not any(d in norm.split() for d in _DAY_INDEX) and not _TOMORROW_RE.search(norm):
        if _is_open_at(current.weekday(), now_minutes):
            return f"Sí, en este momento estamos atendiendo. {SCHEDULE_LINE}"
        return f"No, en este momento estamos cerrados. {SCHEDULE_LINE}"

    if not _OFFICE_CUE_RE.search(norm):
        return None
    if "?" not in message and _CLOSING_COURTESY_RE.search(norm) and not _OFFICE_QUESTION_RE.search(norm):
        return None

    # 2. Día nombrado explícitamente (lunes..domingo)
    mentioned_day: int | None = None
    for word, idx in _DAY_INDEX.items():
        if re.search(rf"\b{word}\b", norm):
            mentioned_day = idx
            break

    asks_afternoon = bool(re.search(r"\b(?:en la tarde|por la tarde|de la tarde|tarde)\b", norm))
    asks_night = bool(re.search(r"\b(?:en la noche|por la noche|de la noche|noche)\b", norm))
    asks_morning = bool(re.search(r"\b(?:en la ma[nñ]ana|por la ma[nñ]ana|de la ma[nñ]ana)\b", norm))
    hour_match = _SPECIFIC_HOUR_RE.search(norm)
    hour_24 = _parse_hour_24(hour_match) if hour_match else None

    if mentioned_day is not None:
        day_label = _DAY_NAMES[mentioned_day]
        if mentioned_day == 6:
            return f"No, los domingos no atendemos. {SCHEDULE_LINE}"
        if mentioned_day == 5:
            if asks_afternoon or asks_night or (hour_24 is not None and not (9 <= hour_24 < 13)):
                return (
                    f"No, los sábados por la tarde no atendemos (solo atendemos de 9:00 a. m. a 1:00 p. m.). "
                    f"{SCHEDULE_LINE}"
                )
            return f"Sí, los sábados atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"
        # Lunes a viernes
        if hour_24 is not None:
            minute = int(hour_match.group(2)) if (hour_match and hour_match.group(2)) else 0
            target_minutes = hour_24 * 60 + minute
            if _is_open_at(mentioned_day, target_minutes):
                return f"Sí, el {day_label} en ese horario sí atendemos. {SCHEDULE_LINE}"
            if 13 * 60 <= target_minutes < 15 * 60:
                return (
                    f"No, el {day_label} en ese horario estamos cerrados "
                    f"(no hay atención de 1:00 p. m. a 3:00 p. m.). {SCHEDULE_LINE}"
                )
            return f"No, el {day_label} en ese horario estamos cerrados. {SCHEDULE_LINE}"
        if asks_night:
            return f"No, por la noche no atendemos. {SCHEDULE_LINE}"
        if asks_morning or asks_afternoon:
            return f"Sí, el {day_label} atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. {SCHEDULE_LINE}"
        return f"Sí, el {day_label} atendemos en horario regular. {SCHEDULE_LINE}"

    # 3. «¿Atienden mañana?»
    if _TOMORROW_RE.search(norm) and not _TODAY_RE.search(norm) and not asks_morning:
        tomorrow_day = (current + timedelta(days=1)).weekday()
        if tomorrow_day == 6:
            return f"No, mañana (domingo) no atendemos. {SCHEDULE_LINE}"
        if tomorrow_day == 5:
            return f"Sí, mañana (sábado) atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"
        return f"Sí, mañana ({_DAY_NAMES[tomorrow_day]}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. {SCHEDULE_LINE}"

    # 4. «¿Hoy atienden?»
    if _TODAY_RE.search(norm):
        today_day = current.weekday()
        if today_day == 6:
            return f"No, hoy (domingo) no atendemos. {SCHEDULE_LINE}"
        if today_day == 5:
            if now_minutes >= 13 * 60:
                return (
                    f"Hoy (sábado) atendimos solo de 9:00 a. m. a 1:00 p. m., así que ya cerramos por hoy. "
                    f"{SCHEDULE_LINE}"
                )
            return f"Sí, hoy (sábado) atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"
        if now_minutes >= 18 * 60:
            return (
                f"Hoy ({_DAY_NAMES[today_day]}) atendimos hasta las 6:00 p. m., así que ya cerramos por hoy. "
                f"{SCHEDULE_LINE}"
            )
        return f"Sí, hoy ({_DAY_NAMES[today_day]}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. {SCHEDULE_LINE}"

    return None
