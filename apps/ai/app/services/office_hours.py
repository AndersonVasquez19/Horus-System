"""Evaluador determinista del horario oficial de atención de Horus Group SRL (hora de Cajamarca, UTC-5).

Resuelve primero cualquier referencia temporal («próximo martes», «martes que viene», «martes 8»,
«pasado mañana», «en 2 días», «8/12», «Navidad», «mañana a las 8 de la mañana», «ahorita») a una
fecha calendario real (`datetime.date`), comprueba primero si es feriado nacional del Perú y recién
después evalúa el día y la hora contra el horario oficial verificado (`horario_atencion`).
"""

from __future__ import annotations

import calendar
import re
from datetime import date, datetime, timedelta, timezone

from app.core.text import normalize

# Cajamarca / Perú: UTC-5 todo el año (sin horario de verano).
LIMA = timezone(timedelta(hours=-5))

SCHEDULE_LINE = (
    "Nuestro horario de atención es de lunes a viernes de 9:00 a. m. a 1:00 p. m. "
    "y de 3:00 p. m. a 6:00 p. m., y los sábados de 9:00 a. m. a 1:00 p. m. "
    "(los domingos no atendemos)."
)
# Cuando la respuesta ya empieza diciendo que el domingo no se atiende, sin repetirlo al final.
SCHEDULE_LINE_NO_SUNDAY = SCHEDULE_LINE.replace(" (los domingos no atendemos).", "")  # ya termina en «p. m.»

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
_DAY_KEYS = ("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")

_OPEN_NOW_RE = re.compile(
    r"\b(?:estan|esta)\s+(?:abiertos?|atendiendo)\s*(?:ahorita|ahora|ya|en este momento)?\b"
    r"|\b(?:atienden|abren)\s+(?:ahorita|ahora|en este momento)\b"
    r"|\b(?:abierto|abiertos)\s+(?:ahorita|ahora)\b"
    r"|\bya\s+abrieron\b"
    r"|\bpuedo\s+(?:ir|acercarme|pasar|llegar)(?:\s+(?:por\s+la\s+(?:oficina|sede)|a\s+la\s+(?:oficina|sede)))?\s+"
    r"(?:ahorita|ahora(?:\s+mismo)?|ya|en este momento)\b"
    r"|\bpuedo\s+(?:ir|acercarme|pasar)\s+(?:ahorita|ahora|ya)\b"
)
_TODAY_RE = re.compile(r"\bhoy\b")
_DAY_AFTER_TOMORROW_RE = re.compile(
    r"\bpasado\s+ma[nñ]ana\b|\b(?:en|de\s+aqui\s+a|dentro\s+de)\s+(?:2|dos)\s+dias\b"
)
_IN_THREE_DAYS_RE = re.compile(r"\b(?:en|de\s+aqui\s+a|dentro\s+de)\s+(?:3|tres)\s+dias\b")
# «mañana» como día siguiente (excluye «pasado mañana» y «de la mañana / en la mañana / por la mañana»).
_TOMORROW_DAY_RE = re.compile(
    r"(?<!\bpasado\s)(?<!\bde la\s)(?<!\ben la\s)(?<!\bpor la\s)(?<!\bdela\s)\bma[nñ]ana\b"
)
_OFFICE_CUE_RE = re.compile(
    r"\b(?:atienden|atencion|abren|abiertos?|cierran|cerrados?|puedo\s+(?:ir|pasar)|ir\s+a|acercarme|pasar\s+(?:por|hoy|manana|el|a\s+las)|"
    r"oficina|sede|local|trabajan|hay\s+atencion|atiende)\b"
)
_OFFICE_QUESTION_RE = re.compile(
    r"\b(?:atienden|atencion|abren|abiertos?|cierran|cerrados?|puedo\s+(?:ir|pasar)|horario|horarios|hasta\s+que\s+hora|a\s+que\s+hora|trabajan|hay\s+atencion)\b"
)
_WH_HOUR_QUESTION_RE = re.compile(r"\b(?:a que hora|hasta que hora|desde que hora|que horario|cual es el horario)\b")
_CLOSING_COURTESY_RE = re.compile(r"\b(?:gracias|muchas gracias|chau|adios|hasta luego)\b")
_COURSE_GUARD_RE = re.compile(
    r"\b(?:curso|cursos|clase|clases|taller|talleres|capacitacion|capacitaciones|diplomado|"
    r"matematica|comunicacion|ciencias sociales|estudiar|llevar)\b"
)
_SPECIFIC_HOUR_RE = re.compile(
    r"\b(?:a las?|hasta las?|desde las?)\s*(\d{1,2})(?::(\d{2}))?\s*"
    r"(?:(am|pm)\b|de la (ma[nñ]ana|tarde|noche)\b)?"
)
_RAW_HOUR_RE = re.compile(
    r"\b(?:a\s+las?|hasta\s+las?|desde\s+las?)\s*(\d{1,2})(?::(\d{2}))?\s*"
    r"(?:(a\.?\s*m\.?|p\.?\s*m\.?)\b|de\s+la\s+(ma[nñ]ana|tarde|noche)\b)?",
    re.IGNORECASE,
)

# Feriados nacionales de fecha fija del Perú (mes, día).
_FIXED_HOLIDAYS: frozenset[tuple[int, int]] = frozenset({
    (1, 1),   # Año Nuevo
    (5, 1),   # Día del Trabajo
    (6, 7),   # Batalla de Arica y Día de la Bandera
    (6, 29),  # San Pedro y San Pablo
    (7, 23),  # Día de la Fuerza Aérea del Perú
    (7, 28),  # Fiestas Patrias
    (7, 29),  # Fiestas Patrias
    (8, 6),   # Batalla de Junín
    (8, 30),  # Santa Rosa de Lima
    (10, 8),  # Combate de Angamos
    (11, 1),  # Día de Todos los Santos
    (12, 8),  # Inmaculada Concepción
    (12, 9),  # Batalla de Ayacucho
    (12, 25), # Navidad
})
_NAMED_HOLIDAYS: tuple[tuple[re.Pattern[str], tuple[int, int] | None], ...] = (
    (re.compile(r"\b(?:navidad|nochebuena\s+y\s+navidad|dia\s+de\s+navidad)\b"), (12, 25)),
    (re.compile(r"\ba[nñ]o\s+nuevo\b"), (1, 1)),
    (re.compile(r"\bfiestas\s+patrias\b"), (7, 28)),
    (re.compile(r"\bdia\s+del\s+trabajo\b|\bdia\s+del\s+trabajador\b"), (5, 1)),
    (re.compile(r"\bsanta\s+rosa\b"), (8, 30)),
    (re.compile(r"\bcombate\s+de\s+angamos\b"), (10, 8)),
    (re.compile(r"\btodos\s+los\s+santos\b"), (11, 1)),
    (re.compile(r"\binmaculada\s+concepcion\b"), (12, 8)),
    (re.compile(r"\bbatalla\s+de\s+ayacucho\b"), (12, 9)),
    (re.compile(r"\bbatalla\s+de\s+arica\b"), (6, 7)),
    (re.compile(r"\bsan\s+pedro\s+y\s+san\s+pablo\b"), (6, 29)),
    (re.compile(r"\bbatalla\s+de\s+junin\b"), (8, 6)),
    (re.compile(r"\b(?:semana\s+santa|jueves\s+santo|viernes\s+santo)\b"), None),
)
_GENERIC_HOLIDAY_RE = re.compile(r"\b(?:en\s+feriados?|los\s+feriados?|feriado\s+nacional|dias?\s+feriados?)\b")

_MONTHS: dict[str, int] = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6, "julio": 7, "agosto": 8,
    "septiembre": 9, "setiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12,
}
_DATE_RE = re.compile(r"\b(\d{1,2})\s+de\s+(" + "|".join(_MONTHS) + r")\b")
_SLASH_DATE_RE = re.compile(r"(?<!\d)(\d{1,2})/(\d{1,2})(?!\d)")
_WEEKDAY_NUMBER_RE = re.compile(
    r"\b(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\s+(\d{1,2})\b(?!\s*(?:am|pm|de\s+la|:))"
)
_NEXT_WEEKDAY_RE = re.compile(
    r"\b(?:proximo|siguiente)\s+(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b"
    r"|\b(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\s+(?:que\s+viene|proximo|siguiente)\b"
)
_THIS_WEEKDAY_RE = re.compile(
    r"\b(?:este|el)\s+(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b"
)
_PLURAL_WEEKDAY_RE = re.compile(r"\blos\s+(lunes|martes|miercoles|jueves|viernes|sabados|domingos)\b")

# El horario publicado no dice nada de los feriados: no se afirma que se atienda ni que no. Sin el día ni el mes, que
# la compuerta de Laravel exige que consten en la fuente citada.
_HOLIDAY_NOTE = "es feriado nacional y nuestro horario no indica atención en feriados; confírmalo con un asesor por WhatsApp."
_CLOSED_NOW_RE = re.compile(
    r"\bya\s+(?:cerraron|cerro|cerraste|cerramos)\b|\b(?:estan|esta)\s+cerrad[oa]s?\b(?!\s+(?:los|el|la)\b)"
)
_OFFICE_VERB_RE = re.compile(r"\b(?:atienden|atencion|abren|cierran|trabajan|hay atencion)\b")
_CLASS_RE = re.compile(r"\b(?:clase|clases|dictan|dicta|horario del curso)\b")
_NOON_CONTINUOUS_RE = re.compile(r"\b(?:de\s+corrido|al\s+mediodia|a\s+la\s+hora\s+de\s+almuerzo|en\s+almuerzo)\b")


def holiday_on(day: date) -> bool:
    """¿Es un feriado nacional de fecha fija en el Perú?"""
    return (day.month, day.day) in _FIXED_HOLIDAYS


def _next_day_of_month(day_num: int, today: date, expected_weekday: int | None = None) -> date | None:
    """Próxima fecha >= today con ese día del mes (ej. «martes 8» → 8 de diciembre)."""
    if not 1 <= day_num <= 31:
        return None
    year, month = today.year, today.month
    first_match: date | None = None
    for _ in range(14):
        last_day = calendar.monthrange(year, month)[1]
        if day_num <= last_day:
            candidate = date(year, month, day_num)
            if candidate >= today:
                if first_match is None:
                    first_match = candidate
                if expected_weekday is None or candidate.weekday() == expected_weekday:
                    return candidate
        month += 1
        if month > 12:
            month = 1
            year += 1
    return first_match


def _asked_date(raw_message: str, norm: str, current: datetime) -> date | None:
    """«el 25 de diciembre» o «el 8/12»: la próxima vez que llega esa fecha (este año o el siguiente)."""
    today = current.date()
    match = _DATE_RE.search(norm)
    if match is not None:
        month, day = _MONTHS[match.group(2)], int(match.group(1))
        for year in (today.year, today.year + 1):
            try:
                candidate = date(year, month, day)
            except ValueError:
                return None
            if candidate >= today:
                return candidate
        return None
    slash = _SLASH_DATE_RE.search(raw_message)
    if slash is not None:
        day, month = int(slash.group(1)), int(slash.group(2))
        if 1 <= month <= 12 and 1 <= day <= 31:
            for year in (today.year, today.year + 1):
                try:
                    candidate = date(year, month, day)
                except ValueError:
                    return None
                if candidate >= today:
                    return candidate
    return None


def _is_open_at(weekday: int, minutes: int) -> bool:
    """Devuelve True si la sede atiende ese día (0=lunes..6=domingo) a ese minuto del día."""
    if weekday == 6:
        return False
    if weekday == 5:
        return 9 * 60 <= minutes < 13 * 60
    return (9 * 60 <= minutes < 13 * 60) or (15 * 60 <= minutes < 18 * 60)


def _extract_hour_minute(raw_message: str) -> tuple[int | None, int]:
    """Extrae (hora_24h, minuto) conservando «:» y «a. m./p. m.» del mensaje original."""
    plain = raw_message.lower().replace("ñ", "n")
    plain = plain.replace("á", "a").replace("é", "e").replace("í", "i").replace("ó", "o").replace("ú", "u")
    match = _RAW_HOUR_RE.search(plain)
    if match is None:
        return None, 0
    hour = int(match.group(1))
    if hour > 23:
        return None, 0
    minute = int(match.group(2)) if match.group(2) else 0
    meridiem_raw = re.sub(r"[^a-z]", "", match.group(3) or "")
    period = match.group(4) or ""
    if meridiem_raw == "pm" or period in {"tarde", "noche"}:
        if 1 <= hour < 12:
            hour += 12
    elif meridiem_raw == "am" or period == "manana":
        if hour == 12:
            hour = 0
    elif 1 <= hour <= 7:
        # En español peruano «a las 2» o «a las 4» en horario comercial suele referirse a la tarde.
        hour += 12
    return hour, minute


def current_office_status(now: datetime | None = None) -> str:
    """Resumen verificado del estado actual de la sede en Cajamarca para contexto del asistente."""
    current = (now or datetime.now(LIMA)).astimezone(LIMA)
    day_label = _DAY_NAMES[current.weekday()]
    is_open = _is_open_at(current.weekday(), current.hour * 60 + current.minute)
    state = "abierto actualmente" if is_open else "cerrado actualmente"
    return f"Hoy es {day_label} en Cajamarca ({state}). {SCHEDULE_LINE}"


def extract_office_day_key(message: str, now: datetime | None = None) -> str | None:
    """Clave cerrada ('lunes'..'domingo') del día mencionado en una consulta de horario, para seguimiento."""
    norm = normalize(message)
    current = (now or datetime.now(LIMA)).astimezone(LIMA)
    for word, idx in _DAY_INDEX.items():
        if re.search(rf"\b{word}\b", norm):
            return _DAY_KEYS[idx]
    if _DAY_AFTER_TOMORROW_RE.search(norm):
        return _DAY_KEYS[(current + timedelta(days=2)).weekday()]
    if _TOMORROW_DAY_RE.search(norm):
        return _DAY_KEYS[(current + timedelta(days=1)).weekday()]
    if _TODAY_RE.search(norm):
        return _DAY_KEYS[current.weekday()]
    asked = _asked_date(message, norm, current)
    if asked is not None:
        return _DAY_KEYS[asked.weekday()]
    return None


def _resolve_specific_date(raw_message: str, norm: str, current: datetime) -> tuple[date | None, str | None, bool]:
    """Resuelve referencias temporales a `(fecha_calendario, etiqueta_relativa, es_feriado_movible)`.

    - `etiqueta_relativa`: 'hoy' | 'manana' | 'pasado_manana' | None.
    - Si la consulta pide un día genérico recurrente («los sábados», «los domingos»), devuelve `(None, None, False)`.
    """
    today = current.date()

    # 1. Feriados nombrados (Navidad, Año Nuevo, Fiestas Patrias, Semana Santa...)
    for pattern, fixed in _NAMED_HOLIDAYS:
        if pattern.search(norm):
            if fixed is None:
                return None, None, True
            month, day = fixed
            for year in (today.year, today.year + 1):
                candidate = date(year, month, day)
                if candidate >= today:
                    return candidate, None, False

    # 2. Fecha explícita («8 de diciembre», «8/12», «25/12»)
    asked = _asked_date(raw_message, norm, current)
    if asked is not None:
        return asked, None, False

    # 3. Día de semana + número («martes 8», «miércoles 9», «viernes 25»)
    wd_num = _WEEKDAY_NUMBER_RE.search(norm)
    if wd_num is not None:
        expected_wd = _DAY_INDEX[wd_num.group(1)]
        resolved = _next_day_of_month(int(wd_num.group(2)), today, expected_wd)
        if resolved is not None:
            return resolved, None, False

    # 4. Expresiones relativas (pasado mañana / en 2 días ANTES que mañana)
    if _DAY_AFTER_TOMORROW_RE.search(norm):
        return today + timedelta(days=2), "pasado_manana", False
    if _IN_THREE_DAYS_RE.search(norm):
        return today + timedelta(days=3), None, False

    # 5. «próximo martes», «martes que viene», «próximo miércoles» -> día correspondiente de la PRÓXIMA semana
    next_wd = _NEXT_WEEKDAY_RE.search(norm)
    if next_wd is not None:
        word = next_wd.group(1) or next_wd.group(2)
        target_wd = _DAY_INDEX[word]
        days_to_next_monday = 7 - today.weekday()
        return today + timedelta(days=days_to_next_monday + target_wd), None, False

    # 6. «mañana» (sin «pasado» y sin «de la mañana»)
    if _TOMORROW_DAY_RE.search(norm) and not _TODAY_RE.search(norm):
        return today + timedelta(days=1), "manana", False

    # 7. «hoy»
    if _TODAY_RE.search(norm):
        return today, "hoy", False

    # 8. Día singular con artículo o demostrativo («este jueves», «el martes», «el lunes») -> próxima fecha calendario
    if not _PLURAL_WEEKDAY_RE.search(norm):
        this_wd = _THIS_WEEKDAY_RE.search(norm)
        if this_wd is not None:
            target_wd = _DAY_INDEX[this_wd.group(1)]
            delta = (target_wd - today.weekday()) % 7
            if delta == 0:
                delta = 7
            return today + timedelta(days=delta), None, False

    return None, None, False


def _evaluate_weekday_and_time(
    weekday: int,
    *,
    rel_label: str | None,
    hour_24: int | None,
    minute: int,
    asks_morning: bool,
    asks_afternoon: bool,
    asks_night: bool,
    is_wh_hour: bool,
    current: datetime,
) -> str:
    """Evalúa horario oficial para un día (0=lunes..6=domingo) con o sin hora concreta."""
    day_label = _DAY_NAMES[weekday]
    now_minutes = current.hour * 60 + current.minute

    if rel_label == "manana":
        prefix_subject = f"mañana ({day_label})"
    elif rel_label == "hoy":
        prefix_subject = f"hoy ({day_label})"
    else:
        prefix_subject = f"el {day_label}"

    # Domingo: siempre cerrado (sin repetir «los domingos no atendemos» al final).
    if weekday == 6:
        if rel_label in {"hoy", "manana"}:
            return f"No, {prefix_subject} no atendemos. {SCHEDULE_LINE_NO_SUNDAY}"
        return f"No, los domingos no atendemos. {SCHEDULE_LINE_NO_SUNDAY}"

    # Sábado: solo 9:00 a. m. a 1:00 p. m.
    if weekday == 5:
        if hour_24 is not None:
            target_minutes = hour_24 * 60 + minute
            if _is_open_at(5, target_minutes):
                if rel_label in {"hoy", "manana"}:
                    return f"Sí, {prefix_subject} en ese horario sí atendemos (de 9:00 a. m. a 1:00 p. m.). {SCHEDULE_LINE}"
                return f"Sí, los sábados en ese horario sí atendemos (de 9:00 a. m. a 1:00 p. m.). {SCHEDULE_LINE}"
            if rel_label in {"hoy", "manana"}:
                return (
                    f"No, {prefix_subject} en ese horario estamos cerrados "
                    f"(los sábados solo atendemos de 9:00 a. m. a 1:00 p. m.). {SCHEDULE_LINE}"
                )
            return (
                f"No, los sábados por la tarde no atendemos (solo atendemos de 9:00 a. m. a 1:00 p. m.). "
                f"{SCHEDULE_LINE}"
            )
        if asks_afternoon or asks_night:
            if rel_label in {"hoy", "manana"}:
                return (
                    f"No, {prefix_subject} por la tarde no atendemos "
                    f"(solo atendemos de 9:00 a. m. a 1:00 p. m.). {SCHEDULE_LINE}"
                )
            return (
                f"No, los sábados por la tarde no atendemos (solo atendemos de 9:00 a. m. a 1:00 p. m.). "
                f"{SCHEDULE_LINE}"
            )
        if rel_label == "hoy" and now_minutes >= 13 * 60 and not is_wh_hour:
            return (
                f"Hoy (sábado) atendimos solo de 9:00 a. m. a 1:00 p. m., así que ya cerramos por hoy. "
                f"{SCHEDULE_LINE}"
            )
        if is_wh_hour and rel_label in {"hoy", "manana"}:
            return f"{prefix_subject.capitalize()} atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"
        if rel_label in {"hoy", "manana"}:
            return f"Sí, {prefix_subject} atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"
        return f"Sí, los sábados atendemos de 9:00 a. m. a 1:00 p. m. {SCHEDULE_LINE}"

    # Lunes a viernes: 9:00-13:00 y 15:00-18:00
    if hour_24 is not None:
        target_minutes = hour_24 * 60 + minute
        if _is_open_at(weekday, target_minutes):
            return f"Sí, {prefix_subject} en ese horario sí atendemos. {SCHEDULE_LINE}"
        if 13 * 60 <= target_minutes < 15 * 60:
            return (
                f"No, {prefix_subject} en ese horario estamos cerrados "
                f"(no hay atención de 1:00 p. m. a 3:00 p. m.). {SCHEDULE_LINE}"
            )
        return f"No, {prefix_subject} en ese horario estamos cerrados. {SCHEDULE_LINE}"

    if asks_night:
        return f"No, por la noche no atendemos. {SCHEDULE_LINE}"

    if rel_label == "hoy":
        if now_minutes >= 18 * 60 and not is_wh_hour:
            return (
                f"Hoy ({day_label}) atendimos hasta las 6:00 p. m., así que ya cerramos por hoy. "
                f"{SCHEDULE_LINE}"
            )
        if is_wh_hour:
            return (
                f"Hoy ({day_label}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. "
                f"{SCHEDULE_LINE}"
            )
        return (
            f"Sí, hoy ({day_label}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. "
            f"{SCHEDULE_LINE}"
        )

    if rel_label == "manana":
        if is_wh_hour:
            return (
                f"Mañana ({day_label}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. "
                f"{SCHEDULE_LINE}"
            )
        return (
            f"Sí, mañana ({day_label}) atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. "
            f"{SCHEDULE_LINE}"
        )

    if asks_morning or asks_afternoon or rel_label == "pasado_manana":
        return f"Sí, el {day_label} atendemos de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m. {SCHEDULE_LINE}"
    return f"Sí, el {day_label} atendemos en horario regular. {SCHEDULE_LINE}"


def evaluate_office_hours_query(message: str, now: datetime | None = None) -> str | None:
    """Evalúa preguntas concretas sobre atención ahora/hoy/mañana/pasado mañana o en un día/feriado/hora específico.

    Devuelve la respuesta exacta en español o None si la consulta no es una pregunta concreta
    sobre disponibilidad de la sede.
    """
    norm = normalize(message)
    # «ola kiero un curso, atienden el sábado en la tarde?» pregunta por la oficina aunque nombre un curso; la hora de
    # una clase («¿a qué hora es la clase?») sigue siendo del curso.
    if _COURSE_GUARD_RE.search(norm) and (not _OFFICE_VERB_RE.search(norm) or _CLASS_RE.search(norm)):
        return None

    current = (now or datetime.now(LIMA)).astimezone(LIMA)
    now_minutes = current.hour * 60 + current.minute

    resolved_date, rel_label, is_movable_holiday = _resolve_specific_date(message, norm, current)
    mentions_weekday = any(re.search(rf"\b{d}\b", norm) for d in _DAY_INDEX)
    names_other_day = (
        mentions_weekday
        or (resolved_date is not None and rel_label != "hoy")
        or is_movable_holiday
        or bool(_GENERIC_HOLIDAY_RE.search(norm))
    )

    # 0. «¿Ya cerraron?»: la respuesta va al revés que «¿están abiertos?».
    if _CLOSED_NOW_RE.search(norm) and not names_other_day:
        if holiday_on(current.date()):
            return f"Hoy {_HOLIDAY_NOTE} {SCHEDULE_LINE}"
        if _is_open_at(current.weekday(), now_minutes):
            return f"No, todavía estamos atendiendo. {SCHEDULE_LINE}"
        return f"Sí, en este momento estamos cerrados. {SCHEDULE_LINE}"

    # 1. «¿Están abiertos ahorita?» / «Puedo ir ahorita?» / «¿Ya abrieron?»
    if _OPEN_NOW_RE.search(norm) and not names_other_day:
        if holiday_on(current.date()):
            return f"Hoy {_HOLIDAY_NOTE} {SCHEDULE_LINE}"
        if _is_open_at(current.weekday(), now_minutes):
            return f"Sí, en este momento estamos atendiendo. {SCHEDULE_LINE}"
        return f"No, en este momento estamos cerrados. {SCHEDULE_LINE}"

    if not _OFFICE_CUE_RE.search(norm):
        return None
    if "?" not in message and _CLOSING_COURTESY_RE.search(norm) and not _OFFICE_QUESTION_RE.search(norm):
        return None

    # 2. Feriados genéricos o movibles («¿Atienden en feriados?», «¿Atienden en Semana Santa?»)
    if is_movable_holiday:
        return f"Ese día {_HOLIDAY_NOTE} {SCHEDULE_LINE}"
    if _GENERIC_HOLIDAY_RE.search(norm) and resolved_date is None:
        return f"En feriados nacionales nuestro horario no indica atención; confírmalo con un asesor por WhatsApp. {SCHEDULE_LINE}"

    # 3. Feriado en la fecha calendario resuelta (SIEMPRE antes de evaluar horario regular del día de semana)
    if resolved_date is not None and holiday_on(resolved_date):
        if rel_label == "hoy":
            return f"Hoy {_HOLIDAY_NOTE} {SCHEDULE_LINE}"
        if rel_label == "manana":
            return f"Mañana {_HOLIDAY_NOTE} {SCHEDULE_LINE}"
        return f"Ese día {_HOLIDAY_NOTE} {SCHEDULE_LINE}"

    asks_afternoon = bool(re.search(r"\b(?:en la tarde|por la tarde|de la tarde|tarde)\b", norm))
    asks_night = bool(re.search(r"\b(?:en la noche|por la noche|de la noche|noche)\b", norm))
    asks_morning = bool(re.search(r"\b(?:en la ma[nñ]ana|por la ma[nñ]ana|de la ma[nñ]ana)\b", norm))
    is_wh_hour = bool(_WH_HOUR_QUESTION_RE.search(norm))
    hour_24, minute = _extract_hour_minute(message)

    # 4. Fecha calendario resuelta (hoy, mañana, pasado mañana, próximo día, fecha explícita)
    if resolved_date is not None:
        return _evaluate_weekday_and_time(
            resolved_date.weekday(),
            rel_label=rel_label,
            hour_24=hour_24,
            minute=minute,
            asks_morning=asks_morning,
            asks_afternoon=asks_afternoon,
            asks_night=asks_night,
            is_wh_hour=is_wh_hour,
            current=current,
        )

    # 5. Día recurrente sin fecha calendario puntual («los sábados», «los domingos», «los lunes a las 8»)
    mentioned_day: int | None = None
    for word, idx in _DAY_INDEX.items():
        if re.search(rf"\b{word}\b", norm):
            mentioned_day = idx
            break
    if mentioned_day is not None:
        return _evaluate_weekday_and_time(
            mentioned_day,
            rel_label=None,
            hour_24=hour_24,
            minute=minute,
            asks_morning=asks_morning,
            asks_afternoon=asks_afternoon,
            asks_night=asks_night,
            is_wh_hour=is_wh_hour,
            current=current,
        )

    # 6. Pregunta por horario de almuerzo / atención de corrido sin nombrar día («¿Atienden de corrido al mediodía?»)
    if _NOON_CONTINUOUS_RE.search(norm):
        return (
            f"No, de lunes a viernes no hay atención de 1:00 p. m. a 3:00 p. m. {SCHEDULE_LINE}"
        )

    return None
