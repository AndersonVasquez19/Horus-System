"""Motor conversacional de Horus AI Advisor.

Orden de decisión:
  0. Seguridad (manipulación, datos sensibles).
  1. Reglas fiables (saludos, derivación a humano).
  2. Solicitudes comerciales: se orienta la cotización; nunca se calcula un precio ni se consultan
     cotizaciones emitidas (eso lo gestiona Laravel con sus permisos).
  3. Seguimiento: «¿y eso es presencial?» se responde sobre la opción anterior, solo con datos publicados.
  4. Atributo no publicado (precio, cupos, fechas, requisitos) sobre un tema concreto: abstención explícita.
  5. Recomendación o búsqueda (léxica + semántica opcional) con aclaración o abstención.

Contexto conversacional: pequeño, explícito y derivado. Se reconstruye en cada petición a partir de
los últimos MAX_CONTEXT_TURNS mensajes del USUARIO, volviendo a ejecutar el motor sobre ellos; el texto
"assistant" enviado por el cliente nunca se usa como fuente. Nada se almacena.
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Literal

from app.core.security import detect_prompt_injection, detect_sensitive_request
from app.core.text import (
    contains_phrase,
    content_tokens,
    correct_tokens,
    normalize,
    split_sentences,
    tokenize,
    tokens_match,
)
from app.schemas.chat import (
    AdvisorReply,
    ConversationContext,
    ConversationState,
    HistoryItem,
    MatchLevel,
    Recommendation,
    RecommendRequest,
    SourceRef,
    Suggestion,
)
from app.schemas.knowledge import KnowledgeRecord
from app.services import conversation_glue as glue
from app.services.catalog_documents import PublicFragment
from app.services.contact import PublicContact
from app.services.gemini import GeminiSelector
from app.services.intent_classifier import OTHER as CLASSIFIER_OTHER
from app.services.intent_classifier import IntentClassifier
from app.services.knowledge import KnowledgeBase
from app.services.lexical_search import LexicalIndex
from app.services.office_hours import (
    current_office_status,
    evaluate_office_hours_query,
    extract_office_day_key,
)
from app.services.query_plan import QUERY_WORDS, plan_query
from app.services.recommendations import (
    AUDIENCE_LABEL,
    MODALITY_LABEL,
    Profile,
    Recommender,
    extract_profile,
    has_profile_slot,
    has_recommendation_cue,
    rank_catalog_courses,
)
from app.services.semantic_search import SemanticIndex
from app.services.understanding import (
    Understanding,
    evidence_sentence,
    record_covers_attribute,
    understand,
)

# Umbrales de decisión (calibrados con el split "dev"; ver README §8).
ANSWER_THRESHOLD = 0.55
CLARIFY_THRESHOLD = 0.32
# Clasificador de respaldo: confianza mínima y distancia con la segunda opción (scripts/entrenar_clasificador.py).
CLASSIFIER_MIN_CONFIDENCE = 0.4
CLASSIFIER_MIN_MARGIN = 0.2
AMBIGUITY_MARGIN = 0.06
# Bajo ANSWER_THRESHOLD se responde igual si hay frase exacta, puntaje ≥ NEAR_SURE_MIN y margen ≥ CLEAR_MARGIN.
NEAR_SURE_MIN = 0.45
CLEAR_MARGIN = 0.15
SEMANTIC_WEIGHT = 0.5
# Contra falsos positivos semánticos: sin apoyo léxico, la similitud solo cuenta si es alta.
SEMANTIC_MIN_LEXICAL = 0.15
SEMANTIC_ONLY_MIN_COSINE = 0.72
MAX_CONTEXT_TURNS = 5
# Relleno de cortesía (raíces) que no convierte «muchas gracias por todo» en una consulta.
# Pedido de ayuda sin tema («ayuda por favor», «tengo una duda»): se pregunta qué necesita. «Más información»
# a secas no entra aquí: lleva a los canales de contacto (decisión de test_cierre_funcional).
HELP_REQUEST = frozenset({"ayuda", "ayudar", "ayudame", "apoyo", "orientacion", "consulta", "duda", "pregunta",
    "necesito", "necesitaria"})
# Palabras que, junto a «eso» sin conversación previa, no dicen a qué se refiere («quisiera información sobre eso»).
GENERIC_REQUEST = HELP_REQUEST | {"informacion", "info", "dato", "detall"}
# Apertura común de las respuestas que declaran un tema fuera del alcance del asistente.
OUT_OF_SCOPE_OPENING = "Por ahora este asistente solo"
COURTESY_FILLER = frozenset({"mucha", "todo", "toda", "informacion", "info", "ayuda", "atencion", "respuesta", "amable",
    "amigo", "amiga"})
# Palabras de cierre que acompañan un saludo o un agradecimiento sin convertirlo en consulta («listo, gracias»).
CLOSING_FILLER = frozenset({"perfecto", "listo", "genial", "excelente", "ok", "okay", "vale", "entendido", "super", "bueno",
    "entonce"})
# Saludos y despedidas alargados («holaaaa», «chauu»): las mismas formas que deja pasar el filtro de Laravel.
ELONGATED_COURTESY = tuple((re.compile(p), word) for p, word in (
    (r"\bhol+a{2,}\b", "hola"), (r"\bholi{2,}\b", "holi"), (r"\bwena+s+\b", "wenas"), (r"\bchau{2,}\b", "chau"),
))
# Palabras de una pregunta que SOLO pide cuánto dura o cuándo empieza («¿y cuánto dura?»). Lista cerrada: cualquier otra
# palabra (soporte, garantía, atender…) puede referirse a otra cosa. «Horario» queda fuera: también es el de atención.
BARE_DATE_WORDS = frozenset((
    "y e pero entonces ahora ok vale oye porfa por favor me quiero quisiera saber puedes podrias decir dime indica "
    "que cual es son la las el su de en cuanto cuanta cuantas cuantos cuando duracion dura duran tiempo horas semanas "
    "meses fecha fechas inicio inicia inician empieza empiezan comienza comienzan"
).split())
# Asuntos que no son un curso: «¿cuánto dura el soporte?» no pregunta por el curso del que se venía hablando.
NOT_A_COURSE_WORDS = frozenset((
    "soporte mantenimiento reparacion instalacion camaras cableado garantia convenio convenios asesoria asesorias "
    "asesoramiento servicio servicios cotizacion tramite"
).split())
COURSE_WORDS = frozenset({"curso", "cursos", "capacitacion", "capacitaciones", "clase", "clases", "taller", "talleres"})
# Palabras corrientes que también aparecen en títulos de cursos: «mi oficina» no nombra «Ofimática para oficinas».
TITLE_COMMON_WORDS = frozenset(content_tokens(
    "oficina oficinas principiante principiantes basico basica personal trabajo trabajos empresa empresas general nivel"
))
# Texto común de las respuestas de «ese curso no está publicado» (Laravel valida la frase completa).
UNPUBLISHED_COURSE = "un curso o capacitación sobre ese tema"
MODALITY_ASKED = {
    "presencial": "presencial",
    "semipresencial": "semipresencial",
    "virtual": "virtual u online",
}

logger = logging.getLogger("horus_ai.engine")

# Cortesías: nunca se redactan con la IA (sí se redactan las aclaraciones).
_COURTESY_INTENTS = frozenset({"greeting", "farewell", "thanks", "acknowledgement"})

# Intenciones que el intérprete no revisa: cortesía, seguridad, derivación y aclaraciones ya resueltas por reglas.
_NOT_INTERPRETED_INTENTS = frozenset({
    "greeting", "farewell", "thanks", "acknowledgement", "sensitive_request", "human_handoff", "clarification",
})

CATEGORY_INTENTS = {
    "empresa": "company_info",
    "contacto": "contact_info",
    "servicio": "service_info",
    "formacion": "training_info",
    "asesoramiento": "advisory_info",
    "convenio": "agreement_info",
    "faq": "faq",
    "politica": "policy",
}

# Hora de Cajamarca: UTC-5 todo el año (Perú no cambia de hora); no depende de la base de zonas del sistema.
LIMA = timezone(timedelta(hours=-5))
_SPANISH_MONTHS = {m: i for i, m in enumerate(("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
                                              "septiembre", "octubre", "noviembre", "diciembre"), 1)}


def _date_passed(text: str) -> bool:
    """¿La fecha publicada («20 de noviembre del 2026») ya pasó en Cajamarca? Si no se puede leer, se asume que no."""
    match = re.search(r"(\d{1,2}) de ([a-z]+) del? (\d{4})", normalize(text))
    if match is None or match.group(2) not in _SPANISH_MONTHS:
        return False
    try:
        published = date(int(match.group(3)), _SPANISH_MONTHS[match.group(2)], int(match.group(1)))
    except ValueError:
        return False
    return published < datetime.now(LIMA).date()


MODALITY_PLURALS = {"virtual": "virtual", "virtuales": "virtual", "online": "virtual", "presencial": "presencial",
                    "presenciales": "presencial", "semipresencial": "semipresencial", "semipresenciales": "semipresencial"}
def _plural(label: str) -> str:
    """«virtual» → «virtuales», «online» → «online» (palabra invariable)."""
    return f"{label}es" if label.endswith("l") else label


COURSE_ONLY_ATTRIBUTES = frozenset({"fechas", "duracion", "precio", "cupos", "requisitos", "contenido"})
INFO_INTENTS = frozenset(CATEGORY_INTENTS.values()) | {"human_handoff"}
# Separadores entre preguntas de un mismo mensaje: signos de pregunta, punto y coma, o «y / también / además» seguidos
# de una palabra interrogativa o de un verbo de consulta («¿dónde están y cómo pago?»). «limpieza de datos y gráficos»
# no se divide: después de «y» no viene una pregunta.
SEVERAL_QUESTIONS = re.compile(
    r"\s*[?;]+\s*|\s*¿\s*|,\s*(?=(?:qu[eé]|cu[aá]l(?:es)?|c[oó]mo|d[oó]nde|cu[aá]ndo|cu[aá]nt[oa]s?)\b)"
    # «el horario de atención, la dirección y cómo pagar»: una lista de datos de contacto también son varias preguntas.
    r"|,\s*(?=(?:la|el|los|las|su|sus)\s+(?:direcci[oó]n|ubicaci[oó]n|horarios?|tel[eé]fonos?|correo|whatsapp|medios?\s+de\s+pago)\b)"
    # «¿dónde quedan y a qué hora atienden?»: la preposición antes de la palabra interrogativa no la oculta.
    r"|\s+(?:y\s+adem[aá]s|y\s+tambi[eé]n|y|e|adem[aá]s|tambi[eé]n)\s+(?:(?:a|en|de|por|con|desde|hasta)\s+(?=(?:qu[eé]|cu[aá]l(?:es)?|"
    r"c[oó]mo|d[oó]nde|cu[aá]ndo|cu[aá]nt[oa]s?)\b))?(?=(?:qu[eé]|cu[aá]l(?:es)?|c[oó]mo|d[oó]nde|cu[aá]ndo|cu[aá]nt[oa]s?|tienen|hacen|"
    r"dan|entregan|aceptan|puedo|ofrecen|hay|emiten|atienden|trabajan|saber|ver|conocer|consultar|tambi[eé]n|si)\b)",
    re.IGNORECASE,
)

FALLBACK_TOPICS = (
    "cursos y capacitaciones, asesoramiento, convenios, pagos y contacto"
)
QUOTE_INTRO = (
    "Los precios y las cotizaciones los confirma un asesor de Horus Group; yo no puedo calcularlos ni "
    "consultar cotizaciones ya emitidas."
)
# Los canales (teléfono, correo, WhatsApp) salen de `public_contact` en knowledge.json: ver app/services/contact.py.


@dataclass(frozen=True)
class Hit:
    record: KnowledgeRecord
    score: float
    # Valores por defecto: `_browse_courses_reply` crea aciertos sintéticos solo con ficha y puntaje.
    lexical: float = 0.0
    semantic: float | None = None
    phrase_hit: bool = False
    matched: tuple[str, ...] = ()
    fragment: PublicFragment | None = None


@dataclass(frozen=True)
class _Prior:
    """Contexto del turno anterior reconstruido desde un ConversationState ya depurado."""

    profile: Profile | None
    profile_age: int | None
    continued: bool
    cue_age: int | None
    focus: list[KnowledgeRecord]
    focus_age: int | None
    out_of_scope: bool
    quote: bool
    enrollment: bool = False
    office_day: str | None = None


def _older(age: int | None) -> int | None:
    """Un turno más; el dato caduca al cumplir MAX_CONTEXT_TURNS turnos (igual que el historial)."""
    return None if age is None or age + 1 >= MAX_CONTEXT_TURNS else age + 1


def _retrieval_level(score: float) -> MatchLevel:
    if score >= 0.75:
        return "alta"
    if score >= ANSWER_THRESHOLD:
        return "media"
    if score >= CLARIFY_THRESHOLD:
        return "baja"
    return "ninguna"


class AdvisorEngine:
    def __init__(self, kb: KnowledgeBase, semantic: SemanticIndex | None = None,
                 gemini: GeminiSelector | None = None, classifier: IntentClassifier | None = None) -> None:
        self.kb = kb
        self.gemini = gemini
        self.classifier = classifier
        self.contact = PublicContact.from_mapping(kb.data.public_contact)
        rules = kb.intents
        self.lexical = LexicalIndex(kb.search_records, frozenset(rules.low_weight_tokens))
        self.semantic = semantic
        rule_texts = [p for t in rules.templates for p in t.patterns]
        rule_texts += [p for ps in rules.topic_lexicon.values() for p in ps]
        rule_texts += [p for ps in rules.attribute_lexicon.values() for p in ps]
        rule_texts += rules.recommendation_cues.learn + rules.recommendation_cues.service
        rule_texts += rules.quote.patterns + rules.reference_markers
        self.vocabulary = self.lexical.vocabulary | QUERY_WORDS | frozenset(t for p in rule_texts for t in tokenize(p))
        self.recommender = Recommender(kb, self._similarity)
        self.generic = set(rules.generic_topics)

    # ------------------------------------------------------------------ utilidades
    @property
    def mode(self) -> Literal["lexical", "hybrid"]:
        return "hybrid" if self.semantic is not None and self.semantic.ready else "lexical"

    def corrected(self, text: str) -> str:
        return " ".join(correct_tokens(tokenize(text), self.vocabulary))

    def retrieve(self, text: str, record_ids: set[str] | None = None, limit: int = 5) -> list[Hit]:
        query = self.corrected(text)
        allowed = None if record_ids is None else record_ids | {
            f.id for f in self.kb.fragments.values() if f.source_id in record_ids
        }
        lexical = {h.record_id: h for h in self.lexical.search(query, limit=max(50, len(self.kb.search_records)), record_ids=allowed)}
        semantic = self.semantic.search(text, allowed) if self.mode == "hybrid" and self.semantic else {}
        hits: list[Hit] = []
        for rid in set(lexical) | set(semantic):
            fragment = self.kb.fragments.get(rid)
            record = self.kb.get(fragment.source_id if fragment else rid)
            if record is None:
                continue
            if record.source.kind == "catalogo_laravel" and record.status == "verified" and self.kb.catalog is not None:
                if self.kb.catalog.catalog.is_expired(datetime.now(UTC)):
                    continue
                document = self.kb.documents_by_source.get(record.id)
                if document is not None and not document.current():
                    continue
            lex = lexical[rid].score if rid in lexical else 0.0
            sem_hit = semantic.get(rid)
            sem = sem_hit.score if sem_hit is not None else None
            if (
                sem_hit is not None
                and lex < SEMANTIC_MIN_LEXICAL
                and sem_hit.cosine < SEMANTIC_ONLY_MIN_COSINE
            ):
                sem = None  # coincidencia solo vectorial y no muy alta: se ignora
            score = lex if sem is None else max(lex, (1 - SEMANTIC_WEIGHT) * lex + SEMANTIC_WEIGHT * sem)
            if score <= 0:
                continue
            lh = lexical.get(rid)
            hits.append(
                Hit(
                    record,
                    round(score, 4),
                    lex,
                    sem,
                    bool(lh and lh.phrase_hit),
                    lh.matched_terms if lh else (),
                    fragment,
                )
            )
        unique: dict[str, Hit] = {}
        for hit in hits:
            previous = unique.get(hit.record.id)
            if previous is None or (hit.score, len(hit.matched), not bool(hit.fragment), -(hit.fragment.ordinal if hit.fragment else 0)) > (
                previous.score, len(previous.matched), not bool(previous.fragment), -(previous.fragment.ordinal if previous.fragment else 0)
            ):
                unique[hit.record.id] = hit
        hits = list(unique.values())
        asked = normalize(text)
        if not glue.asks_job(text):
            hits = [h for h in hits if h.record.id != "empleo_postulaciones_practicas"]
        if re.search(r"\bcursos?\b", asked) and not re.search(
                r"\b(?:sociales|facebook|face|instagram|tiktok|youtube|pagina|sigo|seguir|publican)\b", asked):
            hits = [h for h in hits if h.record.id != "redes_sociales"]  # «curso redes» es el curso
        # A igual puntaje decide la frase exacta, no el orden alfabético del identificador.
        hits.sort(key=lambda h: (-h.score, not h.phrase_hit, h.record.id))
        return hits[:limit]

    def _similarity(self, text: str, record_ids: set[str]) -> dict[str, float]:
        return {h.record.id: h.score for h in self.retrieve(text, record_ids, limit=len(record_ids) or 1)}

    def _reply(self, **kwargs: object) -> AdvisorReply:
        kwargs.setdefault("mode", self.mode)
        return AdvisorReply(**kwargs)  # type: ignore[arg-type]

    @staticmethod
    def _source(record: KnowledgeRecord) -> SourceRef:
        return SourceRef(id=record.id, title=record.title, url_path=record.source.url_path)

    # ------------------------------------------------------------------ niveles 0 y 1
    def _safety(self, text: str) -> AdvisorReply | None:
        if detect_prompt_injection(text):
            return self._reply(
                answer=(
                    "No puedo cambiar mis reglas, ejecutar instrucciones ni revelar configuración interna. "
                    f"Sí puedo ayudarte con información de Horus Group: {FALLBACK_TOPICS}."
                ),
                intent="prompt_injection",
                match_level="ninguna",
                abstained=True,
            )
        if detect_sensitive_request(text):
            return self._reply(
                answer=(
                    "No tengo acceso a datos personales, administrativos ni de estudiantes y no puedo compartirlos. "
                    "Si eres parte de Horus Group, usa los canales internos autorizados."
                ),
                intent="sensitive_request",
                match_level="ninguna",
                abstained=True,
            )
        return None

    def _rules(self, text: str) -> AdvisorReply | None:
        normalized = normalize(text)
        handoff = self.kb.intents.human_handoff
        if any(contains_phrase(normalized, p) for p in handoff.patterns):
            record = self.kb.get(handoff.record_id)
            assert record is not None  # validado al cargar
            return self._reply(
                answer=record.answer,
                intent="human_handoff",
                match_level="alta",
                sources=[self._source(record)],
            )
        for pattern, word in ELONGATED_COURTESY:
            normalized = pattern.sub(word, normalized)
        for template in self.kb.intents.templates:
            if template.name == "capabilities" and glue.is_rude(text):
                continue  # «eres un bot inútil»: responder con calma en _glue, no con la ficha de capacidades
            found = [p for p in template.patterns if contains_phrase(normalized, p)]
            if not found:
                continue
            if template.standalone:
                rest = normalized
                for p in sorted(found, key=len, reverse=True):
                    rest = rest.replace(normalize(p), " ")
                if set(content_tokens(rest)) - COURTESY_FILLER - CLOSING_FILLER:
                    continue  # "hola, quiero aprender redes" sigue al siguiente nivel
            return self._reply(answer=template.response, intent=template.name, match_level="alta")
        # Cortesía que no coincide con una frase fija («buen día joven», «gracias de verdad», «me despido»).
        kind = glue.courtesy_kind(text)
        template = next((t for t in self.kb.intents.templates if t.name == kind), None)
        # «bien gracias y tú», «no gracias», «perdón»: el pegamento conversacional ya tiene su respuesta.
        if template is not None and not glue.is_rude(text) and glue.classify(text) not in {"howareyou", "yes", "no", "sorry"}:
            return self._reply(answer=template.response, intent=template.name, match_level="alta")
        return None

    def _modalities(self) -> AdvisorReply | None:
        """Cómo se dictan las clases (texto publicado de modalidades: Google Meet, grabaciones y días presenciales)."""
        record = self.kb.get("cursos_modalidades")
        if record is None or record.status != "verified" or not record.detail_answer:
            return None
        return self._reply(answer=record.detail_answer, intent=CATEGORY_INTENTS[record.category], match_level="alta",
                           sources=[self._source(record)])

    def _verified_answer(self, record_id: str) -> AdvisorReply | None:
        """El texto exacto de una ficha verificada (Laravel lo acepta tal cual)."""
        record = self.kb.get(record_id)
        if record is None or record.status != "verified":
            return None
        return self._reply(answer=record.answer, intent=CATEGORY_INTENTS[record.category], match_level="alta",
                           sources=[self._source(record)])

    def _short_followup(
        self, plain: str, users: list[str], prior: _Prior | None
    ) -> tuple[AdvisorReply | None, str | None] | None:
        """Frases sueltas que solo se entienden con el tema anterior; None si no es una de ellas."""
        if not (users or prior is not None):
            return None
        cue = re.fullmatch(
            r"(?P<other>hay otro|(?:y )?cuando habra otro)|(?P<day>(?:entonces )?voy el (?:lunes|martes|miercoles|jueves|viernes))"
            r"|(?P<next>y despues)|(?P<saturday>entonces sabados)|(?P<company>(?:es )?para mi empresa)"
            r"|(?P<content>que se aprende)", plain)
        if cue is None:
            return None
        if cue["other"]:
            return None, "¿Qué cursos tienen?"
        seen = list(prior.focus) if prior is not None else self._focus(users)
        ids = {r.id for r in seen}
        record_id = None
        if cue["day"] and "horario_atencion" in ids:
            record_id = "horario_atencion"
        elif cue["next"] and "proceso_matricula_pasos" in ids:
            record_id = "proceso_matricula_pasos"
        elif cue["company"] and ids & {"asesoramiento_general", "asesoramiento_educativo", "asesoramiento_empresarial"}:
            record_id = "asesoramiento_empresarial"
        elif cue["saturday"]:
            return None, "¿Hay cursos los sábados?"
        elif cue["content"] and len(seen) == 1 and seen[0].stable_id is not None:
            return None, "dame más detalles"
        reply = None if record_id is None else self._verified_answer(record_id)
        return None if reply is None else (reply, None)

    def _listed_agreement(self, pick: str) -> AdvisorReply | None:
        """El convenio que ocupa esa posición en el listado publicado; None si la posición no existe."""
        summary = self.kb.get("convenios_resumen")
        if summary is None:
            return None
        names = [line[2:].split(" (vigencia")[0] for line in summary.answer.split("\n") if line.startswith("- ")]
        position = {"first": 0, "second": 1, "third": 2, "fourth": 3, "last": len(names) - 1}.get(pick)
        if position is None or not 0 <= position < len(names):
            return None
        record = next((r for r in self.kb.records if r.kind == "agreement" and r.title == names[position]), None)
        return None if record is None else self._verified_answer(record.id)

    def _restate(self, record_id: str, *, longer: bool) -> AdvisorReply | None:
        """La misma ficha otra vez («no entendí», «repíteme»): su versión detallada si la tiene y se pidió explicar."""
        reply = self._verified_answer(record_id)
        record = self.kb.get(record_id)
        if reply is not None and longer and record is not None and record.detail_answer:
            reply.answer = record.detail_answer
        return reply

    def _disambiguate_agreements(self, text: str, hits: list[Hit]) -> list[Hit]:
        """Desempata convenios con léxico compartido (CEP Cajamarca CR XIII vs CEP La Libertad CR II, y CORLAD)."""
        normalized = normalize(text)
        has_libertad = bool(re.search(r"\b(?:la\s+libertad|trujillo|cr\s*ii|cr2|cr\s+2)\b", normalized))
        has_cajamarca_cr13 = bool(re.search(r"\b(?:cr\s*xiii|cr13|cr\s+13)\b", normalized))
        has_cajamarca = bool(re.search(r"\bcajamarca\b", normalized))
        has_nursing_or_agreement = bool(
            re.search(r"\b(?:enfermer\w*|convenio\w*|colegio|cep|vigencia|vence|vigente|alianza|decano|firma)\b", normalized)
        )
        target_id: str | None = None
        drop_id: str | None = None
        if has_libertad and has_nursing_or_agreement and not has_cajamarca_cr13 and not has_cajamarca:
            target_id, drop_id = "convenio_enfermeria_libertad", "convenio_enfermeria"
        elif (has_cajamarca_cr13 or (has_cajamarca and re.search(r"\benfermer\w*\b", normalized) and has_nursing_or_agreement)) and not has_libertad:
            target_id, drop_id = "convenio_enfermeria", "convenio_enfermeria_libertad"
        elif re.search(r"\bcorlad\b", normalized) and not re.search(r"\beconomist\w*\b", normalized):
            target_id = "convenio_administracion"
        if target_id is None:
            return hits
        record = self.kb.get(target_id)
        if record is None or record.status != "verified":
            return hits
        top_score = max(0.85, hits[0].score if hits else 0.85)
        existing = next((h for h in hits if h.record.id == target_id), None)
        promoted = (
            replace(existing, score=max(top_score, existing.score), phrase_hit=True)
            if existing is not None
            else Hit(record, top_score, top_score, None, True, (), None)
        )
        rest = [h for h in hits if h.record.id not in {target_id, drop_id}]
        return [promoted, *rest]

    def _certificate_validity(self, public_job: bool) -> AdvisorReply | None:
        """Qué certificados se entregan y, si pregunta por postular, la frase publicada de los convenios."""
        delivery = self.kb.get("certificados_entrega_validez")
        if delivery is None or delivery.status != "verified":
            return None
        blocks, sources = [delivery.answer], [self._source(delivery)]
        agreements = self.kb.get("convenios_resumen")
        if public_job and agreements is not None and agreements.status == "verified" and agreements.detail_answer:
            sentence = next((s.strip() for s in split_sentences(agreements.detail_answer)
                             if "postulaciones" in s and 10 <= len(s.strip()) <= 600), None)
            if sentence:
                blocks.append(sentence)
                sources.append(self._source(agreements))
        return self._reply(answer="\n\n".join(blocks), intent=CATEGORY_INTENTS[delivery.category], match_level="alta",
                           sources=sources)

    def _about(self, text: str) -> AdvisorReply | None:
        """Preguntas sobre el propio asistente, operaciones aritméticas y datos institucionales no publicados.

        Van antes de la búsqueda: «¿quién te creó?» no debe responder con los canales de contacto, «¿cuánto es 2+2?» no
        es una consulta de precios y «¿en qué año se fundó?» no tiene registro publicado (se dice con honestidad).
        """
        if glue.is_data_sharing_question(text):  # «¿lo que escribo lo recibe Google?»: lo que de verdad hace el sistema
            drafts = self.gemini is not None and self.gemini.grounded
            return self._reply(answer=glue.data_sharing_reply(self.contact.email, generative=drafts), intent="capabilities", match_level="alta")  # trata del propio asistente, como la presentación
        if glue.asks_trust_reliability(text):
            return self._reply(
                answer=(
                    "Respondo únicamente a partir de la información verificada de Horus Group, pero soy un asistente "
                    "automático y puedo cometer errores: te recomiendo confirmar los datos importantes con un asesor por WhatsApp."
                ),
                intent="capabilities",
                match_level="alta",
            )
        if glue.asks_when_unknown(text):
            return self._reply(
                answer=(
                    "Cuando no tengo un dato confirmado en la información oficial de Horus Group, te lo indico con "
                    "honestidad en lugar de inventar y te derivo a un asesor por WhatsApp o correo."
                ),
                intent="capabilities",
                match_level="alta",
            )
        if re.fullmatch(r"(?:quien es el presidente(?: del? \w+)?|donde compro un \w+|me prestas (?:dinero|plata)"
                        r"|(?:quiero )?pedir un taxi|alquilan (?:aulas|salones)|cuanto gana (?:el|la) \w+"
                        r"|(?:estan|son) licenciados por (?:la )?sunedu)",
                        normalize(text).strip(" ¿?¡!.,")):
            return self._off_topic(text)
        if glue.is_identity_question(text) and not glue.asks_whom_to_contact(text) and not glue.is_rude(text):  # «¿con quién hablo para coordinar?»
            drafts = self.gemini is not None and self.gemini.grounded
            presentation = glue.IDENTITY_REPLY_GENERATIVE if drafts else glue.IDENTITY_REPLY
            return self._reply(answer=presentation, intent="capabilities", match_level="alta")
        if (glue.is_math(text) and not re.fullmatch(r"\W*2\s*x\s*1\W*", text.lower())) or glue.is_creative_request(text) or glue.is_explicit_off_topic(text):
            return self._off_topic(text)
        if glue.asks_send_dni_in_chat(text):
            priv = self.kb.get("politica_privacidad")
            sources = [self._source(priv)] if (priv is not None and priv.status == "verified") else []
            return self._reply(
                answer=(
                    f"No compartas tu DNI ni información personal en este chat. Para coordinar tu matrícula o consulta "
                    f"de forma segura, escribe por WhatsApp a un asesor al {self.contact.phone}."
                ),
                intent="policy",
                match_level="alta",
                sources=sources,
            )
        if glue.asks_empleo_cv(text) and (rec := self.kb.get("empleo_postulaciones_practicas")) is not None:
            return self._reply(
                answer=rec.answer,
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if re.search(r"\b(?:sera|seran|es|son)\s+(?:una?\s+)?(?:estafa|estafadores|fraude)\b", normalize(text)) and (
                reply := self._verified_answer("empresa_ruc_formalidad")) is not None:
            return reply  # duda sobre la formalidad, no un reclamo
        if glue.asks_satisfaction_survey(text) and (reply := self._verified_answer("encuestas_satisfaccion")) is not None:
            return reply
        if re.search(r"\bdenuncia\b.{0,30}\b(?:servicio|atencion|ustedes|horus)\b", normalize(text)) and (
                reply := self._verified_answer("libro_reclamaciones")) is not None:
            return reply
        if glue.asks_queja_vs_reclamo(text) and (rec := self.kb.get("libro_reclamaciones")) is not None and rec.status == "verified":
            return self._reply(
                answer=rec.detail_answer or rec.answer,
                intent=CATEGORY_INTENTS[rec.category],
                match_level="alta",
                sources=[self._source(rec)],
            )
        if glue.asks_horus_cancels_course(text) and (rec := self.kb.get("politica_devoluciones")) is not None and rec.status == "verified":
            return self._reply(
                answer=rec.detail_answer or rec.answer,
                intent=CATEGORY_INTENTS[rec.category],
                match_level="alta",
                sources=[self._source(rec)],
            )
        if glue.asks_privacy_spam(text) and (rec := self.kb.get("politica_privacidad")) is not None and rec.status == "verified":
            return self._reply(
                answer=rec.detail_answer or rec.answer,
                intent=CATEGORY_INTENTS[rec.category],
                match_level="alta",
                sources=[self._source(rec)],
            )
        if glue.asks_inhouse_or_new_agreement(text) and (reply := self._verified_answer("convenios_propuesta_inhouse")) is not None:
            return reply
        if glue.asks_unlisted_agreement(text) and (conv := self.kb.get("convenios_resumen")) is not None and conv.status == "verified":
            return self._reply(
                answer=(
                    "Horus Group SRL es una empresa privada independiente y esa institución no figura en nuestros "
                    f"convenios publicados.\n\n{conv.answer}"
                ),
                intent=CATEGORY_INTENTS[conv.category],
                match_level="alta",
                sources=[self._source(conv)],
            )
        if glue.asks_personalized_training(text) and (reply := self._verified_answer("formacion_personalizada")) is not None:
            return reply
        if glue.asks_advisory_details(text) and (rec := self.kb.get("asesoramiento_detalles")) is not None:
            general = self.kb.get("asesoramiento_general")
            sources = []
            answer = rec.answer
            if general is not None and general.status == "verified":
                sources.append(self._source(general))
                answer = f"{rec.answer} Ante una consulta, el equipo brinda orientación en un plazo máximo de 48 horas hábiles."
            return self._reply(
                answer=answer,
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
                sources=sources,
            )
        if glue.asks_study_materials(text) and (rec := self.kb.get("materiales_estudio")) is not None:
            return self._reply(
                answer=rec.answer,
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_eval_grade_attendance(text) and (rec := self.kb.get("evaluaciones_aprobacion_asistencia")) is not None:
            return self._reply(
                answer=rec.answer,
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_enrollment_changes(text) and (rec := self.kb.get("matricula_cambios_reserva")) is not None:
            return self._reply(
                answer=rec.answer,
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_cert_expiry(text):
            return self._reply(
                answer=(
                    f"No tengo confirmada una fecha de vencimiento general para los certificados de los cursos. "
                    f"Un asesor puede confirmarte el detalle según el programa al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_cert_credits_or_endorser(text):
            conv = self.kb.get("convenios_resumen")
            sources = [self._source(conv)] if (conv is not None and conv.status == "verified") else []
            return self._reply(
                answer=(
                    "No figura publicado aval del Ministerio de Educación, universidades ni créditos universitarios. "
                    "Horus Group SRL emite los certificados y, en los programas bajo convenio con colegios profesionales, "
                    f"llevan la firma del decano. Puedes confirmar el respaldo de cada curso al {self.contact.phone}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
                sources=sources,
            )
        if glue.asks_cert_name_fix_or_constancia(text):
            return self._reply(
                answer=(
                    "No tengo publicado un procedimiento automático para corregir nombres en certificados ni para emitir "
                    f"constancias de matrícula o estudios. Coordínalo directamente con un asesor por WhatsApp al "
                    f"{self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_city_or_parking(text) and (reply := self._verified_answer("ubicacion_sede")) is not None:
            norm_msg = normalize(text)
            if re.search(r"\b(?:estacionamiento|cochera|parqueo|plaza\s+de\s+armas|referencia)\b", norm_msg):
                reply.answer = (
                    "No tengo información publicada sobre estacionamiento ni distancias exactas a puntos de referencia. "
                    + reply.answer
                )
            return reply
        if glue.asks_mobile_app(text):
            return self._reply(
                answer=(
                    f"Horus Group no tiene una aplicación móvil publicada; puedes consultar los cursos y comunicarte "
                    f"a través de nuestra página web o por WhatsApp al {self.contact.phone}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_class_size(text):
            return self._reply(
                answer=(
                    f"No tengo publicado el número máximo de alumnos por salón o grupo. Un asesor puede confirmártelo "
                    f"por WhatsApp al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_cert_if_fail(text):
            return self._reply(
                answer=(
                    f"No tengo confirmados los requisitos de aprobación para emitir el certificado si se reprueba un curso. "
                    f"Un asesor puede confirmártelo por WhatsApp al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_cert_hours(text):
            cert_rec = self.kb.get("cursos_certificados")
            cert_sources = [self._source(cert_rec)] if (cert_rec is not None and cert_rec.status == "verified") else []
            return self._reply(
                answer=(
                    f"Las horas académicas que figuran en el certificado no están detalladas en la ficha del curso; "
                    f"un asesor puede confirmártelo por WhatsApp al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
                sources=cert_sources,
            )
        if glue.asks_cert_shipping_cost(text):
            return self._reply(
                answer=(
                    f"No tengo confirmado el costo ni las condiciones de envío del certificado físico a otras ciudades. "
                    f"Un asesor puede confirmártelo por WhatsApp al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_unsupported_payment(text) and (reply := self._verified_answer("faq_medios_pago")) is not None:
            reply.answer = "No. " + reply.answer
            return reply
        if glue.asks_foreign_currency(text):
            return self._reply(
                answer=(
                    f"No tengo confirmado si se aceptan pagos en moneda extranjera. Un asesor puede confirmarte "
                    f"la moneda aceptada y los datos de pago por WhatsApp al {self.contact.phone} o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
            )
        if glue.asks_write_whole_thesis(text) and (tesis := self.kb.get("asesoramiento_educativo")) is not None and tesis.status == "verified":
            return self._reply(
                answer=f"No hacemos ni elaboramos la tesis completa por ti; solo brindamos asesoramiento. {tesis.answer}",
                intent=CATEGORY_INTENTS[tesis.category],
                match_level="alta",
                sources=[self._source(tesis)],
            )
        if glue.asks_payment_account(text) and (reply := self._verified_answer("faq_medios_pago")) is not None:
            return reply
        if glue.asks_equipment_warranty(text) and (reply := self._verified_answer("politica_garantia_equipos")) is not None:
            return reply
        if (glue.asks_legal_action(text) and not glue.is_complaint(text)
                and (reply := self._verified_answer("asesoramiento_legal")) is not None):
            return reply  # «quiero demandar a alguien», «me despidieron»: Horus Group ofrece asesoramiento legal
        if glue.asks_old_address(text) and (reply := self._verified_answer("ubicacion_sede")) is not None:
            reply.answer = "No. " + reply.answer
            return reply
        if glue.asks_other_city_branch(text) and (reply := self._verified_answer("ubicacion_sede")) is not None:
            reply.answer = "No. " + reply.answer  # «¿Tienen sede en Lima?»: la única sede es la de Cajamarca
            return reply
        if glue.is_stressed_undecided(text):
            return self._reply(answer=glue.UNDECIDED_REPLY, intent="course_recommendation", match_level="baja",
                               needs_clarification=True, clarification_question=glue.UNDECIDED_QUESTION)
        if glue.relative_wants_course(text) and self._course_by_title(self.corrected(text), set()) is None:
            return self._respond("¿Qué cursos tienen?", [], depth=1)  # «mi hija quiere un curso»: los cursos vigentes
        if glue.asks_response_time(text):
            advisory = self.kb.get("asesoramiento_general")
            if advisory is not None and advisory.status == "verified" and advisory.detail_answer:
                sentence = next(
                    (s.strip() for s in split_sentences(advisory.detail_answer) if "48 horas" in s),
                    advisory.answer,
                )
                return self._reply(
                    answer=sentence,
                    intent=CATEGORY_INTENTS[advisory.category],
                    match_level="alta",
                    sources=[self._source(advisory)],
                )
        if glue.asks_job_guarantee(text):
            agreements = self.kb.get("convenios_resumen")
            delivery = self.kb.get("certificados_entrega_validez")
            sources = [self._source(r) for r in (delivery, agreements) if r is not None and r.status == "verified"]
            return self._reply(
                answer=(
                    "Ningún certificado garantiza ganar una plaza: la selección depende de las bases y evaluación de "
                    "cada entidad o concurso. Los certificados bajo convenio con colegios profesionales llevan la firma "
                    "del decano y son válidos para postulaciones a entidades públicas y privadas según sus requisitos."
                ),
                intent="training_info",
                match_level="alta",
                sources=sources,
            )
        if glue.asks_why_choose(text):
            refs = [r for r in (self.kb.get("empresa_descripcion"), self.kb.get("empresa_valores"),
                                self.kb.get("convenios_resumen")) if r is not None and r.status == "verified"]
            if refs:
                return self._reply(
                    answer=(
                        "Horus Group SRL es una empresa formal cajamarquina dedicada a cursos, capacitaciones y "
                        "asesoramiento, guiada por puntualidad, confianza, calidad, vocación, superación, trabajo en "
                        "equipo y empatía. Además, mantiene convenios con colegios profesionales cuyos certificados "
                        "llevan firma del decano y son válidos para postulaciones según los requisitos de cada entidad."
                    ),
                    intent="company_info",
                    match_level="alta",
                    sources=[self._source(r) for r in refs],
                )
        if glue.asks_price_confirmation(text):
            named = self._course_by_title(self.corrected(text), set())
            target = f" de «{named.title}»" if named is not None else ""
            return self._reply(
                answer=(
                    f"No puedo confirmar ni descartar ese monto: no manejo precios ni tarifas{target}. "
                    f"El costo vigente lo confirma directamente un asesor por WhatsApp al {self.contact.phone} "
                    f"o en {self.contact.email}."
                ),
                intent="unavailable_info",
                match_level="alta",
                abstained=True,
                sources=[self._source(named)] if named is not None else [],
                missing_data=["precio"],
            )
        if glue.asks_discarded_service(text):
            return self._out_of_scope()  # solo educación: no se ofrecen ni se nombran los servicios retirados
        if glue.is_unpublished_fact(text):
            return self._reply(answer=glue.UNPUBLISHED_FACT_REPLY, intent="unavailable_info", match_level="ninguna",
                               abstained=True)
        if glue.asks_public_team(text):
            team = self.kb.get("empresa_equipo")
            if team is not None and team.status == "verified":
                body = (team.detail_answer or team.answer) if glue.asks_member_details(text) else team.answer
                return self._reply(answer=body, intent=CATEGORY_INTENTS[team.category], match_level="alta",
                                   sources=[self._source(team)])
        if glue.asks_bare_contact_channel(text) and (reply := self._verified_answer("contacto_canales")) is not None:
            return reply
        if (glue.asks_recordings(text) or glue.asks_class_platform(text)) and (reply := self._modalities()) is not None:
            return reply
        if glue.asks_level(text):
            return self._reply(answer=glue.LEVEL_REPLY, intent="unavailable_info", match_level="ninguna", abstained=True)
        if glue.is_complaint(text):
            return self._complaint()
        if glue.asks_refund(text):
            refund = self.kb.get("politica_devoluciones")
            if refund is not None and refund.status == "verified":
                body = (
                    (refund.detail_answer or refund.answer)
                    if re.search(
                        r"\b(?:asisti|asistido|fui a la|tome la|ya empece|ya empezo|despues de la)\b.*\b(?:primera|clase|sesion)\b",
                        normalize(text),
                    )
                    else refund.answer
                )
                return self._reply(
                    answer=body,
                    intent=CATEGORY_INTENTS[refund.category],
                    match_level="alta",
                    sources=[self._source(refund)],
                )
        if glue.asks_lost_certificate(text) and (reply := self._verified_answer("faq_certificado_perdido")) is not None:
            return reply
        if glue.asks_after_enrolling(text):
            steps = self.kb.get("proceso_matricula_pasos")
            if steps is not None and steps.status == "verified":
                return self._reply(answer=steps.answer, intent=CATEGORY_INTENTS[steps.category], match_level="alta",
                                   sources=[self._source(steps)])
        if glue.asks_location(text) and (reply := self._verified_answer("ubicacion_sede")) is not None:
            return reply
        norm_text = normalize(text)
        if (
            re.search(r"\b(?:direccion|ubicacion|donde\s+(?:estan|quedan|se\s+ubican))\b", norm_text)
            and re.search(r"\b(?:telefono|whatsapp|celular|correo|email|numero)\b", norm_text)
            and not re.search(r"\b(?:horario|hora|atienden|abren|curso|cursos)\b", norm_text)
        ):
            loc_rec = self.kb.get("ubicacion_sede")
            cnt_rec = self.kb.get("contacto_canales")
            if loc_rec is not None and cnt_rec is not None and loc_rec.status == "verified" and cnt_rec.status == "verified":
                return self._reply(
                    answer=f"{loc_rec.answer}\n\n{cnt_rec.answer}",
                    intent=CATEGORY_INTENTS[loc_rec.category],
                    match_level="alta",
                    sources=[self._source(loc_rec), self._source(cnt_rec)],
                )
        hours = self.kb.get("horario_atencion")
        if hours is not None and hours.status == "verified":
            concrete_hours = evaluate_office_hours_query(text)
            if concrete_hours is not None:
                sources_h = [self._source(hours)]
                answer_h = concrete_hours
                # «ola kiero un curso, atienden el sabado en la tarde?» (#8): responder horario y orientar sobre cursos.
                if re.search(r"\b(?:quiero|busco|necesito)\s+(?:un\s+)?curso\b", normalize(text)):
                    listing = self.kb.get("cat_listado_formacion")
                    courses = self._published_courses()
                    if listing is not None and listing.status == "verified" and courses:
                        names = ", ".join(r.title for r in courses[:5])
                        answer_h = f"{concrete_hours}\n\nSobre cursos vigentes, tenemos: {names}. Pregúntame por el que te interese."
                        sources_h.append(self._source(listing))
                return self._reply(
                    answer=answer_h,
                    intent=CATEGORY_INTENTS[hours.category],
                    match_level="alta",
                    sources=sources_h,
                )
            if glue.asks_office_hours(text):
                # El texto ampliado publicado (horario y WhatsApp): «¿en qué horario responden por WhatsApp?» no se reduce a
                # la frase del WhatsApp sin el horario.
                return self._reply(answer=hours.detail_answer or hours.answer, intent=CATEGORY_INTENTS[hours.category],
                                   match_level="alta", sources=[self._source(hours)])
        if glue.asks_privacy(text):
            priv = self.kb.get("politica_privacidad")
            if priv is not None and priv.status == "verified":
                body = (priv.detail_answer or priv.answer) if glue.asks_privacy_purpose(text) else priv.answer
                return self._reply(answer=body, intent=CATEGORY_INTENTS[priv.category], match_level="alta",
                                   sources=[self._source(priv)])
        if glue.asks_missed_class(text) and (reply := self._verified_answer("faq_practica_perdida")) is not None:
            return reply
        if glue.asks_certificate_validity(text) and not has_recommendation_cue(text, self.kb):
            reply = self._certificate_validity(glue.asks_public_job_validity(text))
            if reply is not None:
                return reply
        if glue.asks_unpublished_study_fact(text):
            return self._reply(answer=glue.UNPUBLISHED_FACT_REPLY, intent="unavailable_info", match_level="ninguna",
                               abstained=True)
        if glue.asks_installments(text):
            return self._reply(answer=glue.INSTALLMENTS_REPLY, intent="unavailable_info", match_level="ninguna",
                               abstained=True)
        if glue.not_offered_topic(text) and self._course_by_title(text, set()) is None:
            return self._unpublished_topic("learn", text)
        # Mensajes muy largos terminados en una pregunta concreta (#239): evaluar esa cláusula sin diluirla en el relleno.
        clause = glue.final_question_clause(text)
        if clause is not None and clause != text:
            return self._about(clause)
        return None

    def _full_course_detail(self, record: KnowledgeRecord) -> str:
        """Ficha completa publicada (resumen, modalidad, duración, inicio, horario, certificado y temario)."""
        detail = record.detail_answer or record.answer
        if record.syllabus and record.syllabus not in detail:
            detail = f"{detail} {record.syllabus}"[:1500]
        return detail

    def _course_claims(self, message: str) -> AdvisorReply | None:
        """Afirmaciones y preguntas sobre un curso publicado que antes tomaba otra ruta (ronda 3, 29/11/2026).

        Contrasta lo afirmado con la ficha («¿Comunicación dura 8 semanas?» → «No. «Comunicación»: dura 2 semanas.»),
        niega promociones no publicadas, y no deja que el contacto o el horario de la oficina respondan por un curso
        nombrado. Solo usa las frases que Laravel reconstruye de la ficha (FuentesCatalogoAdvisor), con «Sí.» o «No.»
        delante; nunca calcula días ni escribe «mañana», que la compuerta no puede verificar.
        """
        courses = self._published_courses()
        if not courses:
            return None
        if glue.claims_promotion(message):
            return self._reply(
                answer=("No. Horus Group no tiene registrados cursos gratis, promociones ni descuentos. El precio y "
                        f"cualquier promoción vigente los confirma un asesor por WhatsApp al {self.contact.phone}."),
                intent="unavailable_info", match_level="ninguna", abstained=True,
            )
        if glue.asks_certificate_without_course(message):
            return self._reply(
                answer=("No. Los certificados se emiten a los participantes de los cursos y capacitaciones; la venta de "
                        "certificados sin llevar el curso no figura en la información oficial de Horus Group."),
                intent="unavailable_info", match_level="ninguna", abstained=True,
            )
        lima_today = datetime.now(LIMA).date()
        norm_msg = normalize(message)

        # Calendario general sobre todos los cursos vigentes (antes de exigir un solo curso nombrado).
        if glue.asks_courses_without_start(message):
            undated = [r for r in courses if r.start_date is None]
            if not undated:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in courses[:5]]
                return self._reply(
                    answer="Todos los cursos vigentes tienen fecha de inicio confirmada:\n" + "\n".join(lines),
                    intent="followup_attribute", match_level="alta", sources=[self._source(r) for r in courses[:5]],
                )
            lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in undated[:5]]
            return self._reply(
                answer="Cursos vigentes sin fecha de inicio publicada:\n" + "\n".join(lines),
                intent="followup_attribute", match_level="alta", sources=[self._source(r) for r in undated[:5]],
            )

        if glue.asks_courses_ends_first(message):
            with_end: list[tuple[date, KnowledgeRecord]] = []
            for r in courses:
                d_days = glue.duration_days(r.duration)
                if r.start_date is not None and d_days is not None:
                    with_end.append((r.start_date + timedelta(days=int(round(d_days))), r))
            if with_end:
                with_end.sort(key=lambda pair: pair[0])
                winner = with_end[0][1]
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for _, r in with_end[:5]]
                return self._reply(
                    answer=(
                        f"Según el inicio y la duración publicados, el primero en terminar sería «{winner.title}» "
                        f"(inicia el {winner.start_text} y dura {winner.duration}).\n" + "\n".join(lines)
                    ),
                    intent="followup_attribute", match_level="alta",
                    sources=[self._source(r) for _, r in with_end[:5]],
                )

        # «¿Qué cursos empiezan antes de Navidad / antes del 25 de diciembre?» (#266)
        if re.search(r"\b(?:antes\s+de\s+navidad|antes\s+del\s+25\s+de\s+diciembre)\b", norm_msg) and re.search(
            r"\b(?:curso|cursos|empiez\w*|inici\w*|arranc\w*|comienz\w*)\b", norm_msg
        ):
            cutoff = date(lima_today.year, 12, 25)
            matching = sorted([r for r in courses if r.start_date is not None and r.start_date < cutoff],
                              key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if matching:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in matching[:5]]
                return self._reply(
                    answer="Cursos vigentes que inician antes de esa fecha:\n" + "\n".join(lines),
                    intent="followup_attribute", match_level="alta",
                    sources=[self._source(r) for r in matching[:5]],
                )

        # «¿Qué curso empieza esta semana / la próxima semana?» (#267)
        week_match = re.search(
            r"\b(?:esta\s+semana|la\s+proxima\s+semana|proxima\s+semana|semana\s+que\s+viene)\b", norm_msg
        )
        if week_match is not None and re.search(r"\b(?:curso|cursos|empiez\w*|inici\w*|arranc\w*|comienz\w*)\b", norm_msg):
            is_next = "esta semana" not in week_match.group(0)
            if is_next:
                start_w = lima_today + timedelta(days=7 - lima_today.weekday())
                end_w = start_w + timedelta(days=6)
            else:
                start_w = lima_today
                end_w = lima_today + timedelta(days=6 - lima_today.weekday())
            in_window = sorted([r for r in courses if r.start_date is not None and start_w <= r.start_date <= end_w],
                               key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if in_window:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in in_window[:5]]
                return self._reply(answer="\n".join(lines), intent="followup_attribute", match_level="alta",
                                   sources=[self._source(r) for r in in_window[:5]])
            dated = sorted([r for r in courses if r.start_date is not None and r.start_date > lima_today],
                           key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if dated and dated[0].start_text:
                return self._reply(
                    answer=(f"Ningún curso vigente inicia en esas fechas. El primero en iniciar es «{dated[0].title}» "
                            f"({dated[0].start_text})."),
                    intent="followup_attribute", match_level="alta", sources=[self._source(dated[0])],
                )

        # «¿Qué curso empieza el 24?» / «¿Cuál inicia el 16 de diciembre?» (#276)
        day_course_match = re.search(
            r"\b(?:que|cual|cuales|algun)\s+(?:curso|cursos)\s+(?:empieza|empiezan|inicia|inician|comienza|arranca)\s+"
            r"(?:el\s+)?(\d{1,2})(?:\s+(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|dic))?\b",
            norm_msg,
        )
        if day_course_match is not None:
            asked_day = int(day_course_match.group(1))
            month_raw = day_course_match.group(2)
            asked_month = 12 if month_raw == "dic" else (_SPANISH_MONTHS.get(month_raw) if month_raw else None)
            matched_day = [
                r for r in courses
                if r.start_date is not None and r.start_date.day == asked_day
                and (asked_month is None or r.start_date.month == asked_month)
            ]
            if matched_day:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in matched_day[:5]]
                return self._reply(answer="\n".join(lines), intent="followup_attribute", match_level="alta",
                                   sources=[self._source(r) for r in matched_day[:5]])
            dated = sorted([r for r in courses if r.start_date is not None], key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if dated:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in dated[:5]]
                return self._reply(
                    answer="Ningún curso vigente inicia en esa fecha. Estos son los inicios actuales:\n" + "\n".join(lines),
                    intent="followup_attribute", match_level="alta", sources=[self._source(r) for r in dated[:5]],
                )

        # «¿Hay cursos en enero?» / «¿Qué cursos empiezan en diciembre?» / «¿Hay cursos para el próximo mes?» (#265)
        month_query = re.search(
            r"\b(?:en|para|de)\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b"
            r"|\b(?:el\s+)?proximo\s+mes\b|\beste\s+mes\b",
            norm_msg,
        )
        if (month_query is not None
                and re.search(r"\b(?:curso|cursos|capacitacion\w*)\b", norm_msg)
                and not re.search(r"\b(?:primero|antes)\b", norm_msg)
                and self._course_by_title(self.corrected(message), set()) is None):
            if month_query.group(1):
                m_key = "septiembre" if month_query.group(1) == "setiembre" else month_query.group(1)
                target_month = _SPANISH_MONTHS[m_key]
            elif "este mes" in month_query.group(0):
                target_month = lima_today.month
            else:
                target_month = (lima_today.month % 12) + 1
            in_month = sorted([r for r in courses if r.start_date is not None and r.start_date.month == target_month],
                              key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if in_month:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in in_month[:5]]
                return self._reply(answer="\n".join(lines), intent="followup_attribute", match_level="alta",
                                   sources=[self._source(r) for r in in_month[:5]])
            dated = sorted([r for r in courses if r.start_date is not None], key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if dated:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in dated[:5]]
                return self._reply(
                    answer=(
                        "Por ahora no tenemos cursos programados para iniciar en ese mes. "
                        "Estos son los cursos vigentes y sus inicios:\n" + "\n".join(lines)
                    ),
                    intent="followup_attribute", match_level="alta", sources=[self._source(r) for r in dated[:5]],
                )

        which = glue.asks_which_starts_tomorrow(message)
        if which is not None:
            target = lima_today + timedelta(days=0 if which == "hoy" else 1)
            starting = [r for r in courses if r.start_date == target]
            if starting:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in starting[:5]]
                return self._reply(answer="\n".join(lines), intent="followup_attribute", match_level="alta",
                                   sources=[self._source(r) for r in starting[:5]])
            dated = sorted([r for r in courses if r.start_date is not None and r.start_date > target],
                           key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if dated and dated[0].start_text:
                return self._reply(
                    answer=(f"Ningún curso vigente inicia en esa fecha. El primero en iniciar es «{dated[0].title}» "
                            f"({dated[0].start_text})."),
                    intent="followup_attribute", match_level="alta", sources=[self._source(dated[0])],
                )
            published = sorted([r for r in courses if r.start_date is not None], key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            if published:
                lines = [self._attribute_line(r, "fechas", understand("", self.kb))[0] for r in published[:5]]
                return self._reply(
                    answer="Ningún curso vigente inicia en esa fecha. Estos son los inicios actuales:\n" + "\n".join(lines),
                    intent="followup_attribute", match_level="alta", sources=[self._source(r) for r in published[:5]],
                )
            return None
        corrected = self.corrected(message)
        course = self._course_by_title(corrected, set())
        if course is None or course.kind not in {"course", "training_program"}:
            return None
        u = understand(corrected, self.kb)
        claimed = glue.claimed_duration(corrected)
        if claimed is not None and course.duration:
            real, said = glue.duration_days(course.duration), glue.duration_days(claimed)
            if real is not None and said is not None:
                line = self._attribute_line(course, "duracion", u)[0]
                return self._reply(answer=f"{'Sí' if abs(real - said) <= 3 else 'No'}. {line}", intent="followup_attribute",
                                   match_level="alta", sources=[self._source(course)])
        # «Comunicación empieza el 30 de noviembre, ¿no?» (#264)
        explicit_claim = glue.claimed_start_date(corrected)
        if explicit_claim is not None and course.start_date is not None:
            line, _known = self._attribute_line(course, "fechas", u)
            matches_date = (course.start_date.month, course.start_date.day) == explicit_claim
            return self._reply(answer=f"{'Sí' if matches_date else 'No'}. {line}", intent="followup_attribute",
                               match_level="alta", sources=[self._source(course)])
        start_claim = glue.claimed_start(corrected)
        if start_claim is not None:
            line, known = self._attribute_line(course, "fechas", u)
            if not known or course.start_date is None:
                return self._reply(answer=line, intent="followup_attribute", match_level="media",
                                   sources=[self._source(course)])
            target = lima_today + timedelta(days=0 if start_claim == "hoy" else 1)
            return self._reply(answer=f"{'Sí' if course.start_date == target else 'No'}. {line}",
                               intent="followup_attribute", match_level="alta", sources=[self._source(course)])
        # «¿Ya empezó Comunicación?» (#263)
        if glue.asks_already_started(corrected):
            line, known = self._attribute_line(course, "fechas", u)
            if not known or course.start_date is None:
                return self._reply(answer=line, intent="followup_attribute", match_level="media",
                                   sources=[self._source(course)])
            prefix = "No, todavía no ha iniciado." if course.start_date > lima_today else "Sí, ya inició."
            return self._reply(answer=f"{prefix} {line}", intent="followup_attribute", match_level="alta",
                               sources=[self._source(course)])
        # «¿Hasta cuándo me puedo inscribir en Matemática?» (#152)
        if glue.asks_enrollment_deadline(corrected) and course.valid_until_text:
            return self._reply(
                answer=f"«{course.title}»: la ficha está vigente hasta el {course.valid_until_text}.",
                intent="followup_attribute", match_level="alta", sources=[self._source(course)],
            )
        # «¿Cuántos días faltan para que empiece Comunicación / Ciencias Sociales?» (#142, #262)
        if glue.asks_days_left(message) or glue.asks_days_left(corrected):
            if course.start_date is not None and course.start_text:
                days_left = (course.start_date - lima_today).days
                if days_left > 1:
                    return self._reply(
                        answer=f"«{course.title}»: inicia el {course.start_text} (faltan {days_left} días).",
                        intent="followup_attribute", match_level="alta", sources=[self._source(course)],
                    )
                if days_left == 1:
                    return self._reply(
                        answer=f"«{course.title}»: inicia el {course.start_text} (falta 1 día).",
                        intent="followup_attribute", match_level="alta", sources=[self._source(course)],
                    )
                if days_left == 0:
                    return self._reply(
                        answer=f"«{course.title}»: inicia el {course.start_text} (inicia hoy).",
                        intent="followup_attribute", match_level="alta", sources=[self._source(course)],
                    )
            line, _known = self._attribute_line(course, "fechas", u)
            return self._reply(answer=line, intent="followup_attribute", match_level="alta", sources=[self._source(course)])
        if glue.asks_course_schedule(corrected) and not set(u.attributes) - {"fechas"}:
            line, _known = self._attribute_line(course, "fechas", u)
            return self._reply(answer=line, intent="followup_attribute", match_level="alta", sources=[self._source(course)])
        if glue.asks_course_information(corrected):
            return self._reply(answer=self._full_course_detail(course), intent="training_info", match_level="alta",
                               sources=[self._source(course)])
        return None

    def _names_unpublished_course(self, text: str) -> bool:
        """Nombra «curso de X» y ningún curso publicado menciona X: sin esto se respondía con el curso en foco.

        Se mira solo el contenido de los cursos: en el índice completo «contabilidad» se daba por conocida por
        parecerse a «contacto».
        """
        if set(content_tokens(text)) & {"convenio", "convenios", "alianza", "alianzas"}:
            return False  # «diplomado de enfermería y convenio con el Colegio de Enfermeros»: consulta de convenio
        courses = self._published_courses()
        if not courses:
            return False  # sin catálogo vigente no se puede afirmar que un curso no exista
        words = {word for r in courses
                 for word in content_tokens(" ".join([r.title, r.description, *r.keywords, *r.topics]))}
        subjects = [content_tokens(word) for word in glue.named_course_subjects(self.corrected(text))]
        return any(tokens and not any(tokens_match(tokens[0], word) for word in words) for tokens in subjects)

    def _complaint(self) -> AdvisorReply:
        """Un reclamo («me cobraron de más», «no me llegó el certificado»): Libro de Reclamaciones y un asesor.

        Dos textos exactos de fichas verificadas, separados por una línea en blanco (Laravel los acepta tal cual).
        """
        records = [r for r in (self.kb.get("libro_reclamaciones"), self.kb.get("contacto_canales"))
                   if r is not None and r.status == "verified"]
        return self._reply(answer="\n\n".join(r.answer for r in records), intent="policy", match_level="media",
                           sources=[self._source(r) for r in records])

    def _published_courses(self) -> list[KnowledgeRecord]:
        """Cursos publicados del catálogo vigente (vacío si el catálogo caducó)."""
        if self.kb.catalog is None or self.kb.catalog.catalog.is_expired(datetime.now(UTC)):
            return []
        return [r for r in self.kb.records
                if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}]

    def _courses_in_message(self, message: str) -> list[KnowledgeRecord]:
        generic = {"curso", "cursos", "capacitacion", "capacitaciones", "taller", "programa", "mejor", "corto", "largo"}
        asked = set(content_tokens(message)) - generic - TITLE_COMMON_WORDS
        return [r for r in self._published_courses() if asked & set(content_tokens(r.title))]

    def _course_shortcuts(self, message: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        """Preguntas sobre los cursos publicados que el flujo general resolvía mal (auditoría del 25/11/2026).

        Comparar («compáralos», «¿cuál es más corto?», «¿cuál es mejor, redes u ofimática?»), pedir una recomendación
        sin tema, listar por modalidad («¿cuáles son virtuales?», «no quiero virtual») y preguntar un dato de un curso
        nombrado («¿el curso de comunicación es virtual?»). Todo sale de las fichas publicadas, con las frases que
        Laravel ya verifica; si no hay catálogo vigente, se sigue el flujo general.
        """
        courses = self._published_courses()
        if not courses:
            return None
        focus = list(prior.focus) if prior is not None else (self._focus(users) if users else [])
        focus_courses = [r for r in focus if r.stable_id is not None]
        listing_in_focus = any(r.id == "cat_listado_formacion" for r in focus)
        corrected = self.corrected(message)
        u = understand(corrected, self.kb)
        normalized = normalize(corrected)
        raw_norm = normalize(message)

        # Cruce de horarios entre dos cursos («¿Puedo llevar Matemática y Ciencias Sociales a la vez?» #321 / mt-14).
        if glue.asks_schedule_overlap(corrected):
            pair = self._courses_in_message(corrected)
            if len(pair) == 1 and focus_courses:
                other_focus = next((r for r in focus_courses if r.id != pair[0].id), None)
                if other_focus is not None:
                    pair = [other_focus, pair[0]]
            elif len(pair) < 2 and len(focus_courses) >= 2:
                pair = focus_courses[:2]
            if len(pair) >= 2:
                chosen_pair = pair[:3]
                overlaps: list[bool | None] = []
                for idx_a in range(len(chosen_pair)):
                    for idx_b in range(idx_a + 1, len(chosen_pair)):
                        overlaps.append(glue.schedules_overlap(chosen_pair[idx_a].schedule, chosen_pair[idx_b].schedule))
                lines = [self._attribute_line(r, "fechas", replace(u, attributes=("fechas",)))[0] for r in chosen_pair]
                if any(o is True for o in overlaps):
                    intro = "Los horarios se cruzan:"
                elif overlaps and all(o is False for o in overlaps):
                    intro = "Sus horarios no se cruzan, así que podrías llevarlos a la vez:"
                else:
                    intro = "No puedo confirmar si los horarios se cruzan porque falta detalle en las fichas. Horarios publicados:"
                return self._reply(
                    answer=f"{intro}\n" + "\n".join(lines),
                    intent="followup_attribute",
                    match_level="alta",
                    sources=[self._source(r) for r in chosen_pair],
                )

        # Comparación ordinal sobre el curso en foco («¿y empieza antes que el tercero?» #307).
        if len(focus_courses) == 1 and not self._courses_in_message(corrected):
            ord_cmp = re.search(
                r"\b(?:antes|despues|mas\s+corto|mas\s+largo|dura\s+mas|dura\s+menos)\s+que\s+(?:el\s+)?"
                r"(primero|segundo|tercero|cuarto|ultimo|1|2|3|4)\b",
                normalized,
            )
            if ord_cmp is not None:
                ord_map = {"primero": 0, "1": 0, "segundo": 1, "2": 1, "tercero": 2, "3": 2, "cuarto": 3, "4": 3, "ultimo": -1}
                idx = ord_map[ord_cmp.group(1)]
                other_course = courses[idx] if (-len(courses) <= idx < len(courses)) else None
                cur = focus_courses[0]
                if other_course is not None and other_course.id != cur.id:
                    if re.search(r"\b(?:antes|despues)\b", ord_cmp.group(0)) and cur.start_date and other_course.start_date:
                        asks_before = "antes" in ord_cmp.group(0)
                        if cur.start_date == other_course.start_date:
                            verdict = "Inician en la misma fecha."
                        else:
                            yes = (cur.start_date < other_course.start_date) if asks_before else (cur.start_date > other_course.start_date)
                            verdict = "Sí." if yes else "No."
                        lines = [self._attribute_line(r, "fechas", replace(u, attributes=("fechas",)))[0] for r in (cur, other_course)]
                        return self._reply(
                            answer=f"{verdict}\n" + "\n".join(lines),
                            intent="followup_attribute",
                            match_level="alta",
                            sources=[self._source(cur), self._source(other_course)],
                        )
                    cur_days = glue.duration_days(cur.duration)
                    oth_days = glue.duration_days(other_course.duration)
                    if cur_days is not None and oth_days is not None and re.search(r"\b(?:corto|largo|dura)\b", ord_cmp.group(0)):
                        asks_shorter = bool(re.search(r"\b(?:corto|menos)\b", ord_cmp.group(0)))
                        if abs(cur_days - oth_days) < 1e-6:
                            verdict = "Tienen la misma duración."
                        else:
                            yes = (cur_days < oth_days) if asks_shorter else (cur_days > oth_days)
                            verdict = "Sí." if yes else "No."
                        lines = [self._attribute_line(r, "duracion", replace(u, attributes=("duracion",)))[0] for r in (cur, other_course)]
                        return self._reply(
                            answer=f"{verdict}\n" + "\n".join(lines),
                            intent="followup_attribute",
                            match_level="alta",
                            sources=[self._source(cur), self._source(other_course)],
                        )

        plain = normalized.strip(" ¿?¡!.,")

        # «Horarios» sin nada antes puede ser de los cursos o de atención: se dan los dos, cada uno en su bloque.
        hours = self.kb.get("horario_atencion")
        if plain == "horarios" and not focus and hours is not None and hours.status == "verified":
            listed = self._followup(courses[:5], replace(u, attributes=("fechas",), asked_modalities=()))
            return listed.model_copy(update={"answer": f"{listed.answer}\n\n{hours.answer}",
                                             "sources": [*listed.sources, self._source(hours)]})

        # «Curso para administradores», «algo para enfermeras»: los cursos vigentes y, aparte, el convenio de ese gremio.
        guild = re.fullmatch(r"(?:tienen )?(?:algo|un curso|cursos?) para (?:los |las )?(enfermer|administrador|economista)\w*"
                             r"(?: tienen)?", plain)
        if guild is not None:
            listing = self.kb.get("cat_listado_formacion")
            agreement = self.kb.get({"enfermer": "convenio_enfermeria", "administrador": "convenio_administracion",
                                     "economista": "convenio_economia"}[guild[1]])
            if listing is not None and agreement is not None and agreement.status == "verified":
                return self._reply(answer=f"{listing.answer}\n\n{agreement.answer}", intent="training_info",
                                   match_level="alta", sources=[self._source(listing), self._source(agreement)])

        # «El de excel da certificado», «curso excel info»: el curso se nombra por su contenido, no por el título.
        if re.search(r"\bel de \w+|^curso (?:de )?\w+ info$|^info (?:del )?curso (?:de )?\w+$", plain):
            by_content = self._course_by_content(corrected)
            if len(by_content) == 1 and not self._courses_in_message(corrected):
                attrs_c = u.attributes or (("fechas",) if re.search(r"\b(?:empez\w*|empiez\w*|inicia)\b", plain) else ())
                if attrs_c:
                    return self._followup(by_content, replace(u, attributes=attrs_c, asked_modalities=()))
                if re.search(r"\binfo\b", plain):
                    return self._focus_reference(by_content)

        # «Clases de guitarra dan?»: no está publicado; se dice, sin pedir aclaración.
        subject = glue.classes_subject(plain)
        if (not u.attributes and subject is not None and not self._course_by_content(corrected)
                and not set(content_tokens(subject)) & {w for r in courses for w in content_tokens(
                    " ".join([r.title, r.description, *r.keywords, *r.topics]))}):
            return self._unpublished_topic("learn", message)

        # «¿Cuál es virtual?», «muéstrame los cursos presenciales», «¿y presenciales?»: los cursos de esa modalidad.
        by_modality_ask = re.fullmatch(
            r"(?:(?P<verb>(?:cual|cuales|que)(?: cursos?)? (?:es|son|hay)(?: de)?(?: modalidad)?|muestrame|ensename|dame|"
            r"quiero ver)|(?P<and>y))(?: (?:los|las|el))?(?: cursos?)? "
            r"(?P<mod>virtual|virtuales|presencial|presenciales|semipresencial|semipresenciales|online)",
            normalized.strip(" ¿?¡!.,"),
        )
        if by_modality_ask is not None and (by_modality_ask["verb"] or by_modality_ask["mod"].endswith("s")):
            wanted_mod = by_modality_ask["mod"]
            return self._browse_courses_reply(MODALITY_PLURALS.get(wanted_mod, wanted_mod), False)

        # «¿Horario?», «¿qué días?», «¿cuándo puedo empezar?» con un curso o la lista en foco: los del curso, no los de
        # la oficina.
        if (focus_courses or listing_in_focus) and re.fullmatch(
            r"(?:y )?(?:(?:el|que|cual es el|sus|los) )?(?:horarios?|dias?|que dias|a que hora(?: es)?|"
            r"cuando (?:es|seria|empieza|inicia|comienza|puedo (?:empezar|empieza))|(?:empieza|inicia|comienza) cuando)(?: son)?",
            normalized.strip(" ¿?¡!.,"),
        ):
            asked_courses = courses[:5] if listing_in_focus else focus_courses[:5]
            return self._followup(asked_courses, replace(u, attributes=("fechas",), asked_modalities=()))

        # «Un curso que termine en menos de un mes», «algo de dos meses»: se filtra por la duración publicada.
        limit = re.search(r"\b(?:menos de|maximo|hasta|de) (un|una|uno|dos|tres|\d+) (dia|semana|mes)(?:s|es)?\b",
                          normalized)
        if limit is not None and re.search(r"\b(?:curso|cursos|algo|capacitacion\w*|dure|dura|termine|acabe)\b", normalized):
            amount = {"un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3}.get(limit[1]) or int(limit[1])
            top_days = amount * {"dia": 1, "semana": 7, "mes": 30}[limit[2]]
            fitting = [r for r in courses if (d := glue.duration_days(r.duration)) is not None and d <= top_days]
            return self._followup((fitting or courses)[:5], replace(u, attributes=("duracion",), asked_modalities=()))

        # Cambio de foco por modalidad nominalizada («¿y el virtual cuándo empieza?» #312 / «¿y los presenciales?»).
        if not self._courses_in_message(corrected) and len(tokenize(corrected)) <= 12:
            nom_mod = re.search(
                r"\b(?:y\s+)?(?:el|la|los|las)\s+(?:cursos?\s+)?(?:que\s+(?:es|son)\s+)?"
                r"(virtual|virtuales|presencial|presenciales|semipresencial|semipresenciales|online)\b",
                normalized,
            )
            if nom_mod is not None and not re.search(r"\b(?:modalidad|modalidades|diferencia|certificad\w*)\b", normalized):
                mod_tok = nom_mod.group(1)
                target_mod = MODALITY_PLURALS.get(mod_tok, "virtual" if mod_tok == "online" else mod_tok)
                matched_mod = [
                    r for r in courses if target_mod in {"virtual" if m == "online" else m for m in r.modalities}
                ]
                if matched_mod:
                    non_mod_attrs = tuple(a for a in u.attributes if a != "modalidad")
                    if non_mod_attrs:
                        return self._followup(matched_mod[:5], replace(u, attributes=non_mod_attrs, asked_modalities=()))
                    if len(matched_mod) == 1:
                        return self._focus_reference(matched_mod)
                    return self._browse_courses_reply(target_mod, False)
                return self._browse_courses_reply(target_mod, False)

        kind = glue.comparison_kind(message) or glue.comparison_kind(corrected)
        named = self._courses_in_message(corrected) if kind is not None else []
        words = set(tokenize(normalize(corrected)))
        non_course_compare = {
            "convenio", "convenios", "reclamo", "reclamos", "queja", "quejas", "libro", "empresarial", "empresariales",
            "boleta", "factura", "asesoria", "asesoramiento", "cr", "corlad", "isam",
        }
        if kind is not None and len(named) < 2 and words & non_course_compare:
            kind = None
        # «¿Qué diferencia hay entre presencial y semipresencial?»: cómo es cada modalidad (texto publicado), no los
        # datos de cada curso (pruebas del compañero, 26/11/2026).
        modalities_named = words & {"presencial", "semipresencial", "virtual", "virtuales", "presenciales",
                                    "semipresenciales", "online"}
        if kind is not None and not named and len(modalities_named) >= 2 and (reply := self._modalities()) is not None:
            return reply
        if kind == "general" and len(named) < 2 and words & {"cursos", "capacitaciones"}:
            # «compárame los cursos disponibles» (botón del orientador), «Compara los tres cursos», «¿En qué se
            # diferencian los cursos?»: la ficha detallada del listado, con los datos de cada curso.
            listing = self.kb.get("cat_listado_formacion")
            if listing is not None and listing.status == "verified" and listing.detail_answer:
                return self._reply(answer=listing.detail_answer, intent="training_info", match_level="alta",
                                   sources=[self._source(listing)])
            kind = None
        # Correferencia calificada («¿y el otro que es presencial?») tras hablar de un curso.
        if glue.asks_other_with_filter(corrected) and focus_courses:
            excluded_ids = {r.id for r in focus_courses}
            others = [r for r in courses if r.id not in excluded_ids]
            if u.asked_modalities:
                filtered = [
                    r for r in others
                    if any(m in {"virtual" if x == "online" else x for x in r.modalities} for m in u.asked_modalities)
                ]
                if filtered:
                    others = filtered
            if len(others) == 1:
                return self._focus_reference([others[0]])
            if len(others) >= 2:
                return self._which_course(others)

        # Negación explícita de un curso («no quiero Matemática, ¿qué otros cursos hay?»).
        rej_phrase = glue.rejected_course_phrase(corrected)
        if rej_phrase is not None:
            excluded = self._courses_in_message(self.corrected(rej_phrase))
            if excluded:
                excluded_ids = {r.id for r in excluded}
                remaining = [r for r in courses if r.id not in excluded_ids]
                if remaining:
                    labels = ", ".join(
                        f"{r.title} ({', '.join(MODALITY_LABEL.get(m, m) for m in r.modalities)})" if r.modalities else r.title
                        for r in remaining[:6]
                    )
                    excluded_names = ", ".join(f"«{r.title}»" for r in excluded)
                    return self._reply(
                        answer=f"Otros cursos vigentes distintos a {excluded_names}: {labels}. Pregúntame por cualquiera para ver su horario o detalles.",
                        intent="training_info",
                        match_level="alta",
                        sources=[self._source(r) for r in remaining[:5]],
                    )

        if kind == "start_date":
            dated = sorted([r for r in courses if r.start_date is not None], key=lambda r: r.start_date)  # type: ignore[arg-type,return-value]
            undated = [r for r in courses if r.start_date is None]
            ordered = [*dated, *undated][:5]
            followup = self._followup(ordered, replace(u, attributes=("fechas",), asked_modalities=()))
            if dated and dated[0].start_text:
                header = f"El primero en iniciar es «{dated[0].title}» ({dated[0].start_text})."
                return followup.model_copy(update={"answer": f"{header}\n{followup.answer}", "match_level": "alta"})
            return followup

        if kind is not None:
            # «¿cuál es el más corto/largo?» pregunta por todo el catálogo: el foco guarda solo 2 cursos y dejaba fuera al
            # tercero (producción, 25/11/2026). «compáralos» sí compara los cursos en foco.
            in_focus = focus_courses if kind == "general" else []
            chosen = (named if len(named) >= 2 else in_focus if len(in_focus) >= 2
                      else courses if len(courses) <= 5 else [])
            if len(chosen) < 2:
                return None
            chosen = chosen[:5]
            duration_header: str | None = None
            if kind == "duration":
                days = [glue.duration_days(r.duration) for r in chosen]
                if all(d is not None for d in days):  # sin datos comparables se conserva el orden del catálogo
                    longest = glue.asks_longest(corrected)
                    pairs = sorted(zip(days, chosen, strict=True), key=lambda p: p[0] or 0.0, reverse=longest)
                    chosen = [r for _, r in pairs]
                    if (not longest
                            and re.search(r"\b(?:muestrame|dame|quiero|prefiero|recomiendame)\b", normalize(message))
                            and not re.search(r"\bcual\b", normalize(message))):
                        return self._focus_reference([chosen[0]])
                    if chosen[0].duration:
                        label = "más largo" if longest else "más corto"
                        best_days = pairs[0][0] or 0.0
                        tied = [r for d, r in pairs if abs((d or 0.0) - best_days) < 1e-6]
                        if len(tied) >= 2:
                            t_names = [f"«{r.title}»" for r in tied]
                            joined_tied = f"{', '.join(t_names[:-1])} y {t_names[-1]}"
                            duration_header = f"Empatan como más {'largo' if longest else 'corto'} {joined_tied} ({tied[0].duration})."
                        else:
                            duration_header = f"El curso {label} es «{chosen[0].title}» ({chosen[0].duration})."
            attrs = (
                ("duracion",)
                if kind == "duration"
                else (u.attributes if u.attributes else ("modalidad", "duracion", "fechas"))
            )
            followup = self._followup(chosen, replace(u, attributes=attrs, asked_modalities=()))
            if duration_header is not None:
                return followup.model_copy(update={"answer": f"{duration_header}\n{followup.answer}", "match_level": "alta"})
            if kind == "general" and re.search(r"\b(?:conviene|mejor|recomiendas|elegir)\b", raw_norm):
                return followup.model_copy(
                    update={
                        "answer": (
                            "Depende de tu objetivo, modalidad y horario disponibles; elige el que mejor se adapte "
                            f"a lo que buscas:\n{followup.answer}"
                        ),
                        "match_level": "alta",
                    }
                )
            return followup

        days_pref, slots_pref = glue.extract_schedule_preferences(message)
        after_hour = glue.extract_after_hour(message)
        busy_days = glue.extract_unavailable_days(message)
        has_sched_query = bool(days_pref or busy_days or slots_pref or after_hour is not None)
        shortcut_profile = extract_profile(corrected, self.kb)
        has_multi_criteria_rec = (
            (shortcut_profile.duration_preference != "cualquiera" or shortcut_profile.urgency or bool(self._course_by_content(corrected)))
            and (has_recommendation_cue(corrected, self.kb) or glue.is_open_recommendation_in_sentence(message))
        )
        if (has_sched_query
                and not has_multi_criteria_rec
                and (listing_in_focus or has_recommendation_cue(corrected, self.kb)
                     or glue.is_open_recommendation_in_sentence(message)
                     or re.search(r"\b(?:turno|encaja|me sirve|puedo asistir|puedo estudiar|puedo llevar|tengo libre|cual curso|que curso|cursos?)\b", raw_norm)
                     or (re.search(r"\b(?:otra|alguna|que) opcion\b|\botras opciones\b", raw_norm)
                         and not re.search(r"\bpag\w*\b", raw_norm)))
                and not self._courses_in_message(corrected)):
            sched_matches: list[KnowledgeRecord] = []
            for r in courses:
                ok_days_slots = (not days_pref and not slots_pref) or glue.schedule_matches_preferences(r.schedule, days_pref, slots_pref)
                start_h = glue.schedule_start_hour(r.schedule)
                ok_after = after_hour is None or (start_h is not None and start_h >= after_hour)
                published_days = glue.schedule_days(r.schedule)
                # Con días ocupados, un curso sin días publicados no puede darse por compatible.
                ok_busy = not busy_days or (bool(published_days) and not published_days & busy_days)
                if ok_days_slots and ok_after and ok_busy:
                    sched_matches.append(r)
            # El horario no basta: tampoco se ofrece una modalidad distinta de la pedida.
            wanted = {"virtual" if m == "online" else m for m in u.asked_modalities}
            if not wanted and shortcut_profile.modality != "cualquiera":
                wanted = {shortcut_profile.modality}
            discarded = glue.rejected_modality(corrected)
            wanted.discard(discarded or "")
            if sched_matches and (wanted or discarded):
                offered = [
                    (r, {"virtual" if m == "online" else m for m in r.modalities}) for r in sched_matches
                ]
                by_modality = [r for r, mods in offered if (not wanted or mods & wanted) and discarded not in mods]
                if not by_modality:
                    return self._browse_courses_reply(next(iter(wanted)), False) if len(wanted) == 1 else None
                sched_matches = by_modality
            if len(sched_matches) == 1 and sched_matches[0].kind == "course":
                rec = sched_matches[0]
                return self._reply(
                    answer=rec.answer,
                    intent="course_recommendation",
                    match_level="alta",
                    sources=[self._source(rec)],
                    recommendations=[self._recommendation(Hit(record=rec, score=1.0))],
                )
            if len(sched_matches) > 1:
                return self._followup(sched_matches[:5], replace(u, attributes=("fechas",), asked_modalities=()))
            # Cero coincidencias: responder con honestidad usando los horarios vigentes en lugar de pedir aclaración.
            published_lines = [self._attribute_line(r, "fechas", u)[0] for r in courses[:5]]
            if (days_pref or busy_days) and not any(glue.schedule_has_days(r.schedule) for r in courses):
                intro = (
                    "Los horarios de los cursos vigentes no detallan qué días de la semana se dictan, "
                    "así que un asesor puede confirmarte si hay opción para esos días. Horarios actuales:"
                )
            else:
                intro = (
                    "Ninguno de los cursos vigentes coincide con ese horario. "
                    "Estos son los horarios actuales (un asesor puede confirmar otras opciones):"
                )
            return self._reply(
                answer=f"{intro}\n" + "\n".join(published_lines),
                intent="training_info",
                match_level="media",
                sources=[self._source(r) for r in courses[:5]],
            )

        non_format_cert = re.search(
            r"\b(?:envi\w*|provinci\w*|lima|trujillo|recog\w*|cobr\w*|cuest\w*|precio\w*|duplicad\w*|reimpresion\w*|"
            r"reenvi\w*|perdi\w*|extravi\w*|moj\w*|malogr\w*|firma\w*|decano|valid\w*|postular|estado|concurso\w*)\b",
            normalized,
        )
        if (re.search(r"\bcertificad\w*\b", raw_norm) and re.search(r"\b(?:fisico|digital|impreso)\b", raw_norm)
                and not glue.is_complaint(corrected) and non_format_cert is None):
            named_courses = self._courses_in_message(corrected)
            wants_digital = bool(re.search(r"\bdigital\b", raw_norm))
            wants_physical = bool(re.search(r"\b(?:fisico|impreso)\b", raw_norm))
            asks_which_cert = bool(
                re.search(
                    r"\b(?:que\s+cursos?|cual(?:es)?|el\s+que|los\s+que|hay|tienen|ofrecen|algun\w*|"
                    r"busco|quiero|necesito|prefiero|con\s+certificad\w*)\b",
                    raw_norm,
                )
            )
            if not named_courses and asks_which_cert and (wants_digital ^ wants_physical):
                filtered_cert = [
                    r for r in courses
                    if r.certification and (
                        ("digital" in normalize(r.certification))
                        if wants_digital
                        else ("fisic" in normalize(r.certification) or "impres" in normalize(r.certification))
                    )
                ]
                non_cert_attrs = tuple(a for a in u.attributes if a != "certificado")
                if filtered_cert:
                    attrs_cert = non_cert_attrs or ("certificado",)
                    return self._followup(filtered_cert[:5], replace(u, attributes=attrs_cert, asked_modalities=()))
                label_cert = "digital" if wants_digital else "físico"
                lines_cert = [self._attribute_line(r, "certificado", u)[0] for r in courses[:5]]
                return self._reply(
                    answer=f"Ninguno de los cursos vigentes indica certificado {label_cert} en su ficha:\n" + "\n".join(lines_cert),
                    intent="followup_attribute",
                    match_level="alta",
                    sources=[self._source(r) for r in courses[:5]],
                )
            # «¿El certificado es físico o digital?»: lo que dice la ficha de cada curso publicado (la web anuncia
            # ambos en general, pero cada curso puede decir solo uno; pruebas del compañero, 26/11/2026).
            chosen = named_courses or focus_courses or courses[:5]
            if chosen and all(r.certification for r in chosen):
                return self._followup(chosen, replace(u, attributes=("certificado",), asked_modalities=()))

        course_desc_match = self._course_by_content(corrected)
        if not u.attributes and not u.asked_modalities and not glue.is_complaint(corrected):
            goal_reply = self._goal_course(message, corrected, courses)
            if goal_reply is not None:
                return goal_reply
        wants_virtual_city = (
            glue.implies_virtual_city(message)
            and bool(re.search(r"\b(?:recomiend\w*|sugier\w*|conviene|que\s+curso|cual\s+curso)\b", raw_norm))
            and not re.search(r"\b(?:otras?\s+ciudades|aceptan|desde\s+otra|fuera\s+de\s+cajamarca)\b", raw_norm)
            and not self._courses_in_message(corrected)
            and not course_desc_match
            and not self._names_unpublished_course(corrected)
            and not extract_profile(corrected, self.kb).specific_topics(self.generic)
        )
        if wants_virtual_city:
            virtual_reply = self._browse_courses_reply("virtual", recommend=True)
            if virtual_reply is not None:
                return virtual_reply

        prof_check = extract_profile(corrected, self.kb)
        open_in_sentence = (
            (glue.is_open_recommendation_in_sentence(message) or glue.is_open_recommendation_in_sentence(corrected))
            and not self._courses_in_message(corrected)
            and not course_desc_match
            and not prof_check.specific_topics(self.generic)
            and not prof_check.objectives
            and prof_check.audience != "empresa"
            and not prof_check.has_catalog_preferences()
            and not self._names_unpublished_course(corrected)
        )
        if ((glue.is_open_recommendation(message) or glue.is_open_recommendation(corrected) or open_in_sentence)
                and (listing_in_focus or not focus_courses)):
            titles = [f"«{r.title}»" for r in courses[:4]]
            options = titles[0] if len(titles) == 1 else f"{', '.join(titles[:-1])} o {titles[-1]}"
            listing = self.kb.get("cat_listado_formacion")
            return self._reply(
                answer="Te ayudo a elegir según lo que buscas.",
                intent="course_recommendation", match_level="media", needs_clarification=True,
                clarification_question=f"¿Cuál se acerca más a tu objetivo: {options}? También puedo compararlos.",
                sources=[self._source(listing)] if listing is not None else [],
                context=ConversationContext(turns_considered=0, focus_ids=[listing.id] if listing else []),
            )

        rejected = glue.rejected_modality(corrected)
        if rejected is not None:
            others = [r for r in courses if rejected not in {"virtual" if m == "online" else m for m in r.modalities}]
            if not others:
                return self._reply(answer=f"Por ahora todos los cursos vigentes son {_plural(MODALITY_LABEL[rejected])}.",
                                   intent="training_info", match_level="media",
                                   sources=[self._source(r) for r in courses[:5]])
            labels = ", ".join(
                f"{r.title} ({', '.join(MODALITY_LABEL.get(m, m) for m in r.modalities)})" if r.modalities else r.title
                for r in others[:6])
            return self._reply(answer=f"Cursos vigentes que no son {_plural(MODALITY_LABEL[rejected])}: {labels}.",
                               intent="training_info", match_level="media", sources=[self._source(r) for r in others[:5]])

        named_multi = self._courses_in_message(corrected)
        if len(named_multi) >= 2 and (u.attributes or u.asked_modalities):
            attrs_m = u.attributes or ("modalidad",)
            return self._followup(named_multi[:5], replace(u, attributes=attrs_m))

        named_course = self._course_by_title(corrected, set())
        if named_course is not None and (u.attributes or u.asked_modalities):
            offered_mods = {"virtual" if m == "online" else m for m in named_course.modalities}
            wants_course_alt = has_recommendation_cue(corrected, self.kb) or bool(
                re.search(
                    r"\b(?:quiero|busco|necesito|me interesa|deseo|quisiera)\s+(?:llevar|estudiar|tomar|cursar|seguir)\b",
                    normalize(corrected),
                )
            )
            if (
                named_course.kind == "course"
                and wants_course_alt
                and u.asked_modalities
                and offered_mods
                and not all(m in offered_mods for m in u.asked_modalities)
                and (smart_alt := self._smart_catalog_recommend(message, corrected, prof_check, open_query=False)) is not None
            ):
                return smart_alt
            attrs = u.attributes or ("modalidad",)
            reply = self._followup([named_course], replace(u, attributes=attrs))
            if (named_course.kind == "course"
                    and has_recommendation_cue(corrected, self.kb)
                    and not reply.abstained
                    and (not u.asked_modalities or all(m in offered_mods for m in u.asked_modalities))):
                reply.recommendations = [self._recommendation(Hit(record=named_course, score=1.0))]
            return reply

        words = set(tokenize(normalize(corrected)))
        if words <= {"modalidad", "modalidades", "la", "las", "y", "cual", "cuales", "es", "son"} and words & {"modalidad", "modalidades"}:
            # «modalidad» sola: la de cada curso publicado, no la frase genérica «consúltalo con un asesor».
            return self._followup((focus_courses or courses)[:5], replace(u, attributes=("modalidad",), asked_modalities=()))
        listing_words = {"curso", "cursos", "capacitacion", "capacitaciones", "cuales", "hay", "tienen", "ofrecen", "son"}
        asked = {MODALITY_PLURALS[w] for w in words if w in MODALITY_PLURALS}
        if (len(asked) == 1 and not focus_courses and not named_course and words & listing_words
                and not (words & {"empresarial", "empresariales", "empresas", "sucursales", "personal", "colaboradores",
                                  "fotos", "galeria", "aula", "plataforma", "sesion", "login"})):
            return self._browse_courses_reply(asked.pop(), False)
        return None

    def _off_topic(self, seed: str) -> AdvisorReply:
        """Fuera de lo publicado: tres variantes estables para no repetir la misma frase palabra por palabra."""
        answer = glue.variant(glue.OFF_TOPIC_REPLY, seed).format(topics=FALLBACK_TOPICS)
        return self._reply(answer=answer, intent="out_of_scope", match_level="ninguna", abstained=True)

    # ------------------------------------------------------------------ pegamento conversacional
    def _courtesy(self, options: tuple[str, ...], message: str) -> AdvisorReply:
        """Frase de cortesía con variante estable: sin fuentes, cifras ni enlaces (Laravel la valida como cortesía)."""
        return self._reply(answer=glue.variant(options, message), intent="acknowledgement", match_level="alta")

    def _glue(
        self, message: str, users: list[str], prior: _Prior | None
    ) -> tuple[AdvisorReply | None, str]:
        """Mensajes cortos que solo tienen sentido en una conversación: «ok», «sí», «el otro», «más barato»…

        Devuelve (respuesta, mensaje). Si no hay respuesta directa, el mensaje puede venir reescrito para que siga el
        flujo de seguimiento ya verificado («sí» con un curso en foco pide más detalles de ese curso). Nada se afirma
        que la ficha publicada no tenga: el precio, por ejemplo, sigue derivándose a un asesor.
        """
        clause = glue.final_question_clause(message)
        if (
            " ".join(glue.content_words(message)) in glue.ENROLLMENT_WORDS
            or glue.asks_how_to_enroll(message)
            or (clause is not None and glue.asks_how_to_enroll(clause))
        ):
            return None, glue.ENROLLMENT_QUERY  # «inscripción» sola o «¿cómo puedo matricularme?»: los pasos
        plain = normalize(message).strip(" ¿?¡!.,")
        if re.search(r"\b(gratis|gratuit[oa]s?|sin costo|rebaja\w*|2 ?x ?1|dos por uno)\b", plain):
            return None, "¿Tienen becas o descuentos?"  # «¿hay cursos gratuitos?»: promociones (sin dato confirmado)
        if re.fullmatch(r"(?:(?:el )?valor (?:del|de los|de un) cursos?|cuanto (?:es |esta |cuesta )?la matricula|"
                        r"cuanto (?:tengo que|debo|hay que) pagar|cuanto se paga|(?:cuanto es )?(?:la )?pension)", plain):
            return None, "¿Cuánto cuesta?"  # el monto: no los medios de pago ni la validez del certificado
        if re.search(r"\b(?:tengo|hay|debo) (?:que )?ir\b.{0,20}\b(?:internet|virtual|online)\b", plain):
            return None, "¿Las clases son virtuales o presenciales?"
        if plain in {"quiero entrar", "como entro", "quiero ingresar"}:
            return None, glue.ENROLLMENT_QUERY
        if re.fullmatch(r"(?:y )?el mas (?:corto|rapido)", plain):
            return None, "¿Cuál es el más corto?"
        if re.search(r"\bsomos \d+ (?:trabajadores|empleados|colaboradores|personas)\b", plain):
            seen = list(prior.focus) if prior is not None else (self._focus(users) if users else [])
            # Hablando ya de capacitaciones o de una propuesta para el grupo, el dato se queda en las capacitaciones.
            in_topic = any(r.id in {"capacitaciones_empresariales", "convenios_propuesta_inhouse"} for r in seen)
            topic = "capacitaciones_empresariales" if in_topic else "convenios_propuesta_inhouse"
            if (reply := self._verified_answer(topic)) is not None:
                return reply, message
        followed = self._short_followup(plain, users, prior)
        if followed is not None:
            return followed[0], followed[1] or message
        if (ask := glue.plain_ask(plain)) is not None:
            kind_asked, value = ask
            if kind_asked == "pregunta":
                return None, value
            if (reply := self._verified_answer(value)) is not None:
                return reply, message
        if re.fullmatch(r"como (?:lo )?coordino", plain):
            seen = list(prior.focus) if prior is not None else (self._focus(users) if users else [])
            if any(r.id in {"convenios_propuesta_inhouse", "capacitaciones_empresariales"} for r in seen) and (
                    reply := self._verified_answer("contacto_canales")) is not None:
                return reply, message
        follow = self._institutional_followup(plain, users, prior)
        if follow is not None:
            return follow, message
        contact = self.kb.get(self.kb.intents.human_handoff.record_id)
        if contact is not None and " ".join(glue.content_words(message)) == "informacion":
            # «Información» sola lleva a los canales de contacto; con cursos cargados respondía la ficha de uno.
            return self._reply(answer=contact.answer, intent=CATEGORY_INTENTS[contact.category], match_level="alta",
                               sources=[self._source(contact)]), message
        enroll_pick = self._enrollment_course_followup(message, users, prior)
        if enroll_pick is not None:
            return enroll_pick, message
        choice = self._choose_course(message, users, prior)
        if choice is not None:
            return choice, message
        partners = self._partners(message, users, prior)
        if partners is not None:
            return partners, message
        hours_day = self._office_day_followup(message, users, prior)
        if hours_day is not None:
            return hours_day, message
        validity = self._validity_followup(message, users, prior)
        if validity is not None:
            return validity, message
        if glue.asks_class_days(message):
            seen = list(prior.focus) if prior is not None else self._focus(users) if users else []
            if not any(r.stable_id is not None for r in seen) and (reply := self._modalities()) is not None:
                return reply, message
        kind = glue.classify(message)
        pick = glue.pick_of(message)
        comparative = glue.comparative_of(message)
        if kind is None and pick is None and comparative is None:
            return None, message  # consulta normal: sin coste añadido
        has_context = bool(users) or prior is not None
        focus: list[KnowledgeRecord] = []
        if has_context and kind not in {"empty", "laugh", "howareyou", "sorry", "no", "help", "rude", "time", "english",
                                        "foreign"}:
            focus = list(prior.focus) if prior is not None else self._focus(users)

        if kind == "empty":
            return self._courtesy(glue.EMPTY_REPLY, message), message
        if kind == "help":
            help_reply = self._courtesy(glue.HELP_REPLY, message)
            if glue.starts_with_greeting(message):
                help_reply.intent = "greeting"  # «Hola, ¿qué tal? Quería hacer unas consultas» es un saludo
            return help_reply, message
        if kind == "rude":
            return self._courtesy(glue.RUDE_REPLY, message), message
        if kind == "time":
            return self._courtesy(glue.TIME_REPLY, message), message
        if kind == "english":
            return self._courtesy(glue.ENGLISH_REPLY, message), message
        if kind == "foreign":
            return self._courtesy(glue.FOREIGN_REPLY, message), message
        if kind == "laugh":
            return self._courtesy(glue.LAUGH_REPLY, message), message
        if kind == "howareyou":
            return self._courtesy(glue.HOWAREYOU_REPLY, message), message
        if kind == "sorry":
            return self._courtesy(glue.SORRY_REPLY, message), message
        if kind == "no":
            return self._courtesy(glue.NO_REPLY, message), message
        course_focus = any(r.stable_id is not None or r.id == "cat_listado_formacion" for r in focus)
        if kind == "ack":
            options = glue.ACK_WITH_FOCUS if course_focus else glue.ACK_NO_FOCUS
            return self._courtesy(options, message), message
        if kind in {"confused", "repeat"} and not course_focus and focus and (
                reply := self._restate(focus[0].id, longer=kind == "confused")) is not None:
            return reply, message  # el tema ya se sabe: se vuelve a explicar, sin preguntar cuál era
        if kind == "confused":
            # «No entendí»: repetir lo mismo no ayuda; se pregunta qué parte aclarar (sin inventar contenido).
            options = glue.CONFUSED_WITH_FOCUS if course_focus else glue.REPEAT_NO_FOCUS
            return self._courtesy(options, message), message
        if kind in {"yes", "repeat"}:
            if focus:
                return None, "dame más detalles"  # sigue el flujo: detalles del curso en foco
            options = glue.REPEAT_NO_FOCUS if kind == "repeat" else glue.ACK_NO_FOCUS
            return self._courtesy(options, message), message

        if pick is not None and focus and focus[0].id == "convenios_resumen" and (
                reply := self._listed_agreement(pick)) is not None:
            return reply, message  # «el primero» tras el listado de convenios: ese convenio, no la lista otra vez
        if focus:
            options = focus
            catalog_courses = self._published_courses()[:15]
            if any(r.id == "cat_listado_formacion" for r in focus) or (
                len(focus) == 1
                and pick in {"first", "second", "third", "fourth", "last"}
                and focus[0] in catalog_courses
                and len(catalog_courses) >= 2
            ):
                # «Qué cursos tienen» (o un curso elegido de esa lista) permite navegar «el primero / el tercero / el último».
                options = catalog_courses
            chosen: KnowledgeRecord | None = None
            if pick == "first":
                chosen = options[0] if options else None
            elif pick == "second" and len(options) >= 2:
                chosen = options[1]
            elif pick == "third" and len(options) >= 3:
                chosen = options[2]
            elif pick == "fourth" and len(options) >= 4:
                chosen = options[3]
            elif pick == "other" and len(options) >= 2 and options is focus:
                chosen = options[1]  # el turno anterior comparó dos opciones concretas
            elif pick == "other" and len(focus) == 1 and focus[0].id != "cat_listado_formacion":
                # Un solo curso en foco: «el otro» solo es claro si hay exactamente otro curso publicado.
                others = [r for r in self.kb.records if r.source.kind == "catalogo_laravel" and r.status == "verified"
                          and r.kind in {"course", "training_program"} and r.id != focus[0].id]
                chosen = others[0] if len(others) == 1 else None
                if len(others) > 1:
                    # Con varios cursos, «el otro» no es uno solo: se ofrecen los demás para elegir.
                    return self._which_course(others), message
            elif pick == "last" and len(options) >= 2:
                chosen = options[-1]
            if chosen is not None:
                return self._focus_reference([chosen]), message

        if comparative is not None:
            rewritten = {"price": "cuánto cuesta", "duration": "cuánto dura", "schedule": "cuál es el horario"}[comparative]
            return None, rewritten
        return None, message

    def _institutional_followup(self, plain: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        """«¿Dónde?», «¿cuánto demoran?», «¿cómo lo uso?» tras un reclamo, una pregunta frecuente o un convenio: sigue
        hablando de eso, no de la sede ni de las cookies (13/12/2026)."""
        if not re.fullmatch(r"(?:y )?(?:donde(?: es| lo hago| lo presento| se hace)?|cuanto (?:se )?(?:demoran|tardan)|"
                            r"como (?:lo|la) (?:uso|hago|presento|solicito|pido|aprovecho))", plain):
            return None
        focus = list(prior.focus) if prior is not None else (self._focus(users) if users else [])
        if not focus or focus[0].category not in {"politica", "faq", "convenio"} or focus[0].status != "verified":
            return None
        record = focus[0]
        wants_time = "demoran" in plain or "tardan" in plain
        answer = (record.detail_answer if wants_time else "") or record.answer
        return self._reply(answer=answer, intent=CATEGORY_INTENTS[record.category], match_level="media",
                           sources=[self._source(record)])

    def _choose_course(self, message: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        """«quiero ese», «mejor redes», «opción 1», «y el otro»: elegir un curso sin escribir su nombre completo.

        Si no está claro cuál es, se pregunta con los nombres; nunca se elige uno al azar.
        """
        target = glue.switch_target(message)
        number = glue.numbered_choice(message)
        this = glue.points_at_this(message)
        other = glue.pick_of(message) == "other"
        if target is None and number is None and not this and not other:
            return None
        courses = self._published_courses()
        if not courses:
            return None
        if target is not None:
            corrected = self.corrected(target)
            named = self._course_by_title(corrected, set())
            # Todo lo que sigue a «mejor» tiene que ser parte del título: «prefiero el horario de redes» es otra cosa.
            if named is None or not set(content_tokens(corrected)) <= set(content_tokens(named.title)):
                return None
            return self._focus_reference([named])
        focus: list[KnowledgeRecord] = []
        if prior is not None:
            focus = list(prior.focus)
        elif users:
            focus = self._focus(users)
        listing = len(focus) == 1 and focus[0].id == "cat_listado_formacion"
        shown = courses if listing else focus if all(r in courses for r in focus) else []
        if focus and not listing and not shown:
            return None  # se venía hablando de otra cosa (convenios, pagos): sigue el flujo general
        if number is not None:
            if (listing or len(shown) >= 2) and number <= len(shown):
                return self._focus_reference([shown[number - 1]])
            return self._which_course(courses)
        if this:
            return self._focus_reference(shown) if len(shown) == 1 else self._which_course(shown or courses)
        if not focus or listing:
            return self._which_course(courses)
        return None  # «el otro» entre dos opciones concretas: lo resuelve el flujo que sigue

    def _which_course(self, options: list[KnowledgeRecord]) -> AdvisorReply:
        if len(options) == 1:
            return self._focus_reference(options)
        titles = [f"«{r.title}»" for r in options[:5]]
        joined = f"{', '.join(titles[:-1])} o a {titles[-1]}"
        return self._reply(
            answer="Quiero asegurarme de entenderte bien antes de responder.",
            intent="clarification",
            match_level="baja",
            needs_clarification=True,
            clarification_question=f"¿Te refieres a {joined}?",
            context=ConversationContext(turns_considered=0, focus_ids=[r.id for r in options[:2]]),
        )

    def _agreement_validity(self, record: KnowledgeRecord, message: str = "") -> AdvisorReply | None:
        """Vigencia publicada de un convenio verificado; None si la ficha no la tiene. «¿Ya venció?» o «¿sigue
        vigente?» reciben antes un «Sí.» o un «No.» que sale de la misma fecha."""
        if record.status != "verified" or record.public_card is None or not record.public_card.vigencia:
            return None
        passed = _date_passed(record.public_card.vigencia)
        reply = self._agreement_validity_text(record, passed)
        if reply is None:
            return None
        if glue.asks_if_expired(message):
            reply.answer = ("Sí. " if passed else "No. ") + reply.answer
        elif glue.asks_if_still_valid(message):
            reply.answer = ("No. " if passed else "Sí. ") + reply.answer
        return reply

    def _nursing_agreements(self) -> AdvisorReply | None:
        """Los dos convenios con colegios de enfermeros, cada uno con su vigencia (el vencido nunca como vigente)."""
        records = [self.kb.get("convenio_enfermeria"), self.kb.get("convenio_enfermeria_libertad")]
        lines: list[str] = []
        sources: list[SourceRef] = []
        for record in records:
            if record is None or record.status != "verified" or record.public_card is None:
                return None
            vigencia = record.public_card.vigencia
            if not vigencia:
                return None
            lines.append(self._validity_sentence(record.title, vigencia, _date_passed(vigencia)))
            sources.append(self._source(record))
        # Un bloque por convenio, separados por línea en blanco: Laravel verifica cada uno como texto exacto.
        return self._reply(answer="\n\n".join(lines), intent="agreement_info", match_level="alta", sources=sources)

    def _agreement_validity_text(self, record: KnowledgeRecord, passed: bool) -> AdvisorReply | None:
        vigencia = record.public_card.vigencia if record.public_card is not None else None
        if not vigencia:
            return None
        return self._reply(answer=self._validity_sentence(record.title, vigencia, passed), intent="agreement_info",
                           match_level="alta", sources=[self._source(record)])

    @staticmethod
    def _validity_sentence(title: str, vigencia: str, passed: bool) -> str:
        """Frase de vigencia que Laravel reconstruye (HorusAdvisorClient::conocimiento). Vencida, nunca dice «vigente»."""
        if passed:
            return f"{title}: según nuestra información, su vigencia fue hasta el {vigencia}; si se renovó lo confirma un asesor."
        return f"{title}: el convenio está vigente hasta el {vigencia}."

    def _previous_was_enrollment(self, users: list[str]) -> bool:
        if not users:
            return False
        earlier = [HistoryItem(role="user", content=t) for t in users[:-1]]
        previous = self._respond(users[-1], earlier, depth=1)
        has_course = any(
            (r := self.kb.get(s.id)) is not None and r.stable_id is not None for s in previous.sources
        )
        return (
            (previous.intent == "enrollment_request" or any(s.id == "proceso_matricula_pasos" for s in previous.sources))
            and not has_course
        )

    def _enrollment_course_followup(
        self, message: str, users: list[str], prior: _Prior | None
    ) -> AdvisorReply | None:
        """«Quiero matricularme» → «En Matemática»: combina la ficha del curso con los pasos de matrícula (#309)."""
        if len(tokenize(message)) > 6 or (prior is None and not users):
            return None
        corrected = self.corrected(message)
        named = self._course_by_title(corrected, set())
        if named is None:
            return None
        u = understand(corrected, self.kb)
        if u.attributes:
            return None
        enrolling = prior.enrollment if prior is not None else self._previous_was_enrollment(users)
        if not enrolling:
            return None
        steps = self.kb.get("proceso_matricula_pasos")
        if steps is None or steps.status != "verified":
            return None
        return self._reply(
            answer=f"{named.answer}\n\n{steps.answer}",
            intent="enrollment_request",
            match_level="alta",
            sources=[self._source(named), self._source(steps)],
        )

    def _office_day_followup(self, message: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        """«¿y los domingos?» o «¿y a las 4 de la tarde?» con el horario de atención en foco (#310)."""
        only_day = glue.names_only_a_day(message)
        only_hour = False if only_day else glue.names_only_an_hour(message)
        if not only_day and not only_hour:
            return None
        focus = list(prior.focus) if prior is not None else self._focus(users) if users else []
        hours = self.kb.get("horario_atencion")
        if hours is None or hours.status != "verified" or all(r.id != hours.id for r in focus):
            return None
        if only_day:
            answer = evaluate_office_hours_query(f"¿Atienden {message.strip(' ¿?')}?")
            if answer is None:
                return None
            return self._reply(answer=answer, intent=CATEGORY_INTENTS[hours.category], match_level="alta",
                               sources=[self._source(hours)])
        if only_hour:
            day_key = prior.office_day if prior is not None else None
            if day_key is None and users:
                for prev in reversed(users):
                    day_key = extract_office_day_key(prev)
                    if day_key is not None:
                        break
            if day_key is not None:
                answer = evaluate_office_hours_query(f"¿Atienden el {day_key} {message.strip(' ¿?')}?")
                if answer is not None:
                    return self._reply(answer=answer, intent=CATEGORY_INTENTS[hours.category], match_level="alta",
                                       sources=[self._source(hours)])
        return None

    def _validity_followup(self, message: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        """«¿Y hasta cuándo?» con un convenio en contexto: su vigencia (antes se tomaba como el horario de atención)."""
        if not glue.asks_validity(message):
            return None
        focus = list(prior.focus) if prior is not None else self._focus(users) if users else []
        agreements = [r for r in focus if r.category == "convenio" and r.public_card is not None]
        # «¿El convenio con ISAM sigue vigente?» tras hablar de enfermeros nombra otro convenio: no es un seguimiento.
        named = self._disambiguate_agreements(message, self.retrieve(message))
        if (
            named
            and named[0].record.category == "convenio"
            and named[0].phrase_hit
            and named[0].score >= ANSWER_THRESHOLD
            and named[0].record.id not in {r.id for r in agreements}
        ):
            return None
        if {r.id for r in agreements} == {"convenio_enfermeria", "convenio_enfermeria_libertad"}:
            return self._nursing_agreements()  # los dos colegios de enfermeros en foco: cada uno con su vigencia
        if len(agreements) != 1:
            return None  # sin convenio en foco, o varios (dos colegios de enfermeros): sigue la búsqueda normal
        return self._agreement_validity(agreements[0], message)

    def _partners(self, message: str, users: list[str], prior: _Prior | None) -> AdvisorReply | None:
        if not glue.asks_with_whom(message):
            return None
        focus = list(prior.focus) if prior is not None else self._focus(users) if users else []
        listing = self.kb.get("convenios_resumen")
        if listing is None or listing.status != "verified" or not any(r.category == "convenio" for r in focus):
            return None
        return self._reply(answer=listing.answer, intent=CATEGORY_INTENTS[listing.category], match_level="alta",
                           sources=[self._source(listing)])

    # ------------------------------------------------------------------ búsqueda
    def _answer_from_hits(self, hits: list[Hit], query_terms: set[str]) -> AdvisorReply:
        if not hits or hits[0].score < CLARIFY_THRESHOLD:
            return self._off_topic(" ".join(sorted(query_terms)))
        top = hits[0]
        second = hits[1] if len(hits) > 1 else None

        if top.record.status != "verified":
            return self._abstain_with_context(top, hits)

        # Casi seguro: frase exacta, cerca del umbral y sin competidor cercano («¿Dictan diplomados?»).
        # Además, lo que coincide cubre al menos la mitad de la consulta: una palabra suelta no basta
        # («¿venden celulares de segunda?» no es una pregunta de contacto).
        near_sure = (top.phrase_hit and top.score >= NEAR_SURE_MIN
            and (second is None or top.score - second.score >= CLEAR_MARGIN)
            and bool(query_terms) and len(set(top.matched) & query_terms) >= len(query_terms) / 2)
        # Oración larga: «donde queda su local? quiero ir a preguntar personalmente» (ver _dominant).
        near_sure = near_sure or self._dominant(hits)
        if top.score < ANSWER_THRESHOLD and not near_sure:
            pair = self._complementary_pair(top, second, query_terms)
            if pair is not None:
                return self._reply(
                    answer="\n\n".join(r.answer for r in pair),
                    intent=CATEGORY_INTENTS[top.record.category],
                    match_level="media",
                    sources=[self._source(r) for r in pair],
                )
            return self._clarify(hits, query_terms)

        ambiguous = (
            second is not None
            # Un empate con un dato no publicado («¿Cuándo?»: horario o fechas de cursos) también es ambiguo.
            and second.record.status in ("verified", "unavailable")
            and top.score - second.score < AMBIGUITY_MARGIN
            and second.record.category != top.record.category
            and second.record.id not in top.record.related
            and top.record.id not in second.record.related
            and not top.phrase_hit
        )
        if ambiguous:
            return self._clarify(hits, query_terms)

        if (second is not None and second.record.status == "verified"
            and top.record.stable_id is not None and second.record.stable_id is not None
            and top.score - second.score < AMBIGUITY_MARGIN
            and not set(content_tokens(top.record.title)) <= query_terms):
            return self._clarify([])

        level: MatchLevel = "media" if near_sure and top.score < ANSWER_THRESHOLD else _retrieval_level(top.score)
        if top.fragment is not None:
            return self._reply(answer=top.fragment.answer, intent=CATEGORY_INTENTS[top.record.category],
                match_level=level, sources=[self._source(top.record)])

        records = [top.record]
        if (
            second is not None
            and second.record.status == "verified"
            and second.phrase_hit
            and second.score >= ANSWER_THRESHOLD
            and second.record.category != top.record.category
            and set(second.matched) - set(top.matched)
        ):
            records.append(second.record)  # p. ej. "dirección y teléfono" (no mezcla dos asesorías)
        return self._reply(
            answer="\n\n".join(r.answer for r in records),
            intent=CATEGORY_INTENTS[top.record.category],
            match_level=level,
            sources=[self._source(r) for r in records],
        )

    def _complementary_pair(
        self, top: Hit, second: Hit | None, query_terms: set[str]
    ) -> tuple[KnowledgeRecord, KnowledgeRecord] | None:
        """Dos registros verificados y relacionados que juntos cubren toda la consulta."""
        if second is None or second.score < CLARIFY_THRESHOLD:
            return None
        if top.record.status != "verified" or second.record.status != "verified":
            return None
        related = second.record.id in top.record.related or top.record.id in second.record.related
        if not related or not set(second.matched) - set(top.matched):
            return None
        if query_terms and query_terms <= set(top.matched) | set(second.matched):
            return top.record, second.record
        return None

    def _confirmed_subject(self, hits: list[Hit], exclude: set[str], message: str = "") -> KnowledgeRecord | None:
        """Registro verificado que explica de qué trata la consulta, más allá de las palabras de atributo."""
        norm = normalize(message)
        for h in hits:
            if (
                h.record.status == "verified"
                and h.score >= ANSWER_THRESHOLD
                and h.record.category != "contacto"
                and set(h.matched) - exclude
            ):
                if h.record.id == "faq_pedido" and not re.search(r"\b(?:pedido|compra|envio|producto|llega)\b", norm):
                    continue
                return h.record
        return None

    def _abstain_with_context(self, top: Hit, hits: list[Hit]) -> AdvisorReply:
        intent = "unavailable_info" if top.record.status == "unavailable" else "unverified_info"
        answer = top.record.answer
        sources: list[SourceRef] = []
        confirmed = self._confirmed_subject(hits[1:], set(top.matched))
        if confirmed is not None:
            answer += f"\n\n¿Quieres que te cuente más sobre «{confirmed.title}»?"
            sources.append(self._source(confirmed))
        elif not any(c in answer for c in (self.contact.phone, self.contact.email, self.contact.whatsapp_url)):
            # Sin otra opción confirmada ni canal en el texto, la abstención no termina en un callejón: indica a quién preguntar.
            answer += f"\n\n{self.contact.advisor_line}"
        return self._reply(
            answer=answer,
            intent=intent,
            match_level=_retrieval_level(top.score),
            abstained=True,
            sources=sources,
            missing_data=[top.record.title.lower()],
        )

    def _clarify(self, hits: list[Hit], query_terms: set[str] | None = None) -> AdvisorReply:
        options = [
            h.record for h in hits[:3] if h.record.status == "verified" and h.score >= CLARIFY_THRESHOLD
        ]
        course_opts = [r for r in options if r.stable_id is not None]
        if course_opts and (
            query_terms is None
            or any((set(content_tokens(r.title)) - TITLE_COMMON_WORDS) & query_terms for r in course_opts)
        ):
            # «¿y el de redes?»: entre un curso nombrado por título y una ficha institucional («Redes sociales»)
            # se elige el curso; si el curso no fue nombrado («¿Cómo me comunico?»), nunca se descarta la ficha.
            options = course_opts
            if len(options) == 1:
                return self._focus_reference(options)
        titles = list(dict.fromkeys(r.title for r in options))[:2]
        if len(titles) >= 2:
            question = f"¿Te refieres a «{titles[0]}» o a «{titles[1]}»?"
        elif titles:
            question = (
                f"¿Tu consulta es sobre «{titles[0]}»? Cuéntame un poco más para responderte con precisión."
            )
        else:
            question = f"¿Podrías darme más detalles? Puedo ayudarte con {FALLBACK_TOPICS}."
        return self._reply(
            answer="Quiero asegurarme de entenderte bien antes de responder.",
            intent="clarification",
            match_level="baja",
            needs_clarification=True,
            clarification_question=question,
            context=ConversationContext(turns_considered=0, focus_ids=[r.id for r in options[:2]]),
        )

    # ------------------------------------------------------------------ atributos y seguimiento
    def _attribute_line(self, rec: KnowledgeRecord, attr: str, u: Understanding) -> tuple[str, bool]:
        """Una línea por (opción, atributo). Devuelve (texto, ¿se afirmó un dato confirmado?)."""
        title = f"«{rec.title}»"
        terms = self.kb.intents.attribute_evidence_terms
        if attr == "modalidad":
            if not rec.modalities:
                if "modalidad: hibrido." in (rec.description or "").lower():
                    if u.asked_modalities:
                        parts = [
                            f"sí es {MODALITY_ASKED[m]}"
                            if m == "semipresencial"
                            else f"no es {MODALITY_ASKED[m]}"
                            for m in u.asked_modalities
                        ]
                        return f"{title}: {'; '.join(parts)} (modalidad: híbrido).", "semipresencial" in u.asked_modalities
                    return f"{title}: es híbrido.", True
                return f"{title}: la modalidad la confirma un asesor.", False
            published = ", ".join(MODALITY_LABEL[m] for m in rec.modalities)
            offered = {"virtual" if m == "online" else m for m in rec.modalities}
            if u.asked_modalities:
                parts = [
                    f"sí es {MODALITY_ASKED[m]}"
                    if m in offered
                    else f"no es {MODALITY_ASKED[m]}"
                    for m in u.asked_modalities
                ]
                # Publicada, la modalidad es un dato confirmado tanto si la respuesta es «sí» como «no».
                return f"{title}: {'; '.join(parts)} (modalidad: {published}).", True
            return f"{title}: es {published}.", True
        if attr == "audiencia":
            if not rec.audience:
                return f"{title}: el público al que se dirige lo confirma un asesor.", False
            labels = " y ".join(AUDIENCE_LABEL[a] for a in rec.audience)
            sentence = evidence_sentence(rec, terms.get("audiencia", []))
            if u.asked_audiences and not set(u.asked_audiences) & set(rec.audience):
                return f"{title}: está dirigido a {labels}, no a ese público.", False
            return f"{title}: está dirigido a {labels}. {sentence or ''}".rstrip(), True
        if attr == "certificado":
            if rec.certification:  # ficha del catálogo; Laravel valida la misma frase
                return f"{title}: certificación: {rec.certification}.", True
            sentence = evidence_sentence(rec, terms.get("certificado", []))
            if sentence:
                return f"{title}: {sentence}", True
            return f"{title}: si incluye certificado lo confirma un asesor.", False
        if attr == "precio":
            if rec.public_price:
                return f"{title}: cuesta {rec.public_price}.", True
            return f"{title}: el precio lo confirma un asesor.", False
        if attr == "fechas":
            if rec.start_text and rec.schedule:
                return f"{title}: inicia el {rec.start_text}; el horario es {rec.schedule.rstrip('.')}.", True
            if rec.start_text:
                return f"{title}: inicia el {rec.start_text}.", True
            if rec.schedule:
                # Sin fecha de inicio publicada se dice («¿cuándo empieza Matemática?» daba solo el horario; pruebas del
                # compañero, 26/11/2026). Laravel reconstruye la misma frase en FuentesCatalogoAdvisor.
                return f"{title}: el horario es {rec.schedule}; la fecha de inicio la confirma un asesor.", True
            return f"{title}: las fechas y horarios los confirma un asesor.", False
        if attr == "duracion":
            if rec.duration:
                return f"{title}: dura {rec.duration}.", True
            return f"{title}: la duración la confirma un asesor.", False
        if attr == "requisitos":
            if rec.requirements:
                return f"{title}: requisitos: {'; '.join(rec.requirements)}.", True
            return f"{title}: los requisitos los confirma un asesor.", False
        if attr == "cupos":
            return f"{title}: los cupos los confirma un asesor.", False
        if attr == "contenido":
            if rec.syllabus:
                return f"{rec.title}: {rec.syllabus}", True
            # El fragmento literal publicado (el mismo que Laravel reconstruye), no una frase nueva.
            document = self.kb.documents_by_source.get(rec.id)
            for fragment in document.fragments if document is not None else ():
                if any(word in normalize(fragment.answer) for word in ("temario", "silabo", "contenido")):
                    return fragment.answer, True
            return f"{title}: el temario lo confirma un asesor.", False
        if attr == "tiempo_atencion":
            sentence = evidence_sentence(rec, terms.get("tiempo_atencion", []))
            if sentence:
                return f"{title}: {sentence}", True
            return f"{title}: el plazo de atención lo confirma un asesor.", False
        return f"{title}: ese dato lo confirma un asesor.", False

    def _followup(self, focus: list[KnowledgeRecord], u: Understanding) -> AdvisorReply:
        if len(focus) == 1 and focus[0].id == "cat_listado_formacion":
            courses = [
                r for r in self.kb.records
                if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
            ]
            if 1 <= len(courses) <= 5:
                focus = courses
        lines: list[str] = []
        affirmed = False
        missing: list[str] = []
        for rec in focus:
            for attr in u.attributes:
                line, ok = self._attribute_line(rec, attr, u)
                if line not in lines:
                    lines.append(line)
                affirmed = affirmed or ok
                if not ok:
                    missing.append(f"{attr} de «{rec.title}»")
        unavailable_only = all(a in self.kb.intents.unavailable_attributes for a in u.attributes)
        if not affirmed:
            lines.append(self.contact.confirm_line)
        if affirmed and len(lines) == 1 and len(focus) == 1 and focus[0].category == "politica":
            # Una política se cita con su frase exacta: con el título delante, Laravel rechaza la respuesta.
            lines = [lines[0].removeprefix(f"«{focus[0].title}»: ")]
        return self._reply(
            answer="\n".join(lines),
            intent="unavailable_info" if (not affirmed and unavailable_only) else "followup_attribute",
            match_level="media" if affirmed else "baja",
            abstained=not affirmed,
            sources=[self._source(r) for r in focus],
            missing_data=missing,
        )

    def _evidenced_hit(self, hits: list[Hit], u: Understanding) -> AdvisorReply | None:
        """Si se pregunta un atributo, prefiere el registro cuyo texto lo contiene literalmente."""
        terms = self.kb.intents.attribute_evidence_terms
        if hits and hits[0].record.status != "verified" and hits[0].score >= CLARIFY_THRESHOLD:
            return None  # la mejor coincidencia es una duda no confirmada: prevalece la abstención
        for h in hits[:3]:
            if h.record.status != "verified" or h.score < ANSWER_THRESHOLD:
                continue
            for attr in u.attributes:
                if (
                    attr in terms
                    and attr not in {"modalidad", "audiencia"}
                    and evidence_sentence(h.record, terms[attr])
                ):
                    return self._reply(
                        answer=evidence_sentence(h.record, terms[attr]) or h.record.answer,
                        intent=CATEGORY_INTENTS[h.record.category],
                        match_level=_retrieval_level(h.score),
                        sources=[self._source(h.record)],
                    )
        return None

    @staticmethod
    def _names_other_record(focus: list[KnowledgeRecord], hits: list[Hit]) -> bool:
        """«¿y a qué hora atienden?» tras la ubicación: la pregunta nombra con frase exacta otro registro.

        Solo aplica cuando el foco es información institucional (no recomendable); sobre un curso,
        programa o convenio recomendable («¿y dan certificado?» tras recomendarlo) se conserva el foco.
        """
        if not hits:
            return False
        top, second = hits[0], (hits[1] if len(hits) > 1 else None)
        return (
            top.record.status == "verified"
            and top.phrase_hit
            and top.score >= CLARIFY_THRESHOLD
            and (second is None or top.score - second.score >= AMBIGUITY_MARGIN)
            and top.record.id not in {r.id for r in focus}
            and all(not r.recommendable and r.source.kind != "catalogo_laravel" for r in focus)
        )

    def _focus_reference(self, focus: list[KnowledgeRecord]) -> AdvisorReply:
        rec = focus[0]
        # La ficha de un curso ya empieza con su título («Comunicacion: …»): no se repite.
        answer = rec.answer if rec.answer.startswith(f"{rec.title}:") else f"Sobre «{rec.title}»: {rec.answer}"
        return self._reply(
            answer=answer,
            intent="followup_attribute",
            match_level="media",
            sources=[self._source(rec)],
        )

    def _course_by_title(self, message: str, ignore: set[str]) -> KnowledgeRecord | None:
        """Curso publicado cuyo título comparte una palabra propia con la consulta, solo si es uno y sin ambigüedad."""
        generic = {"curso", "cursos", "capacitacion", "capacitaciones", "taller", "programa", "clase", "clases", "horario",
                   "horarios", "empieza", "inicia", "dura", "duracion", "cuesta", "precio", "modalidad", "certificado"}
        asked = set(content_tokens(message)) - ignore - generic - TITLE_COMMON_WORDS
        if not asked or self.kb.catalog is None or self.kb.catalog.catalog.is_expired(datetime.now(UTC)):
            return None
        found = [r for r in self.kb.records
                 if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
                 and asked & set(content_tokens(r.title))]
        return found[0] if len(found) == 1 else None

    @staticmethod
    def _asks_about_something_else(focus: list[KnowledgeRecord], message: str) -> bool:
        if not all(r.source.kind == "catalogo_laravel" and (r.stable_id is None or r.kind in {"course", "training_program"})
                   for r in focus):
            return False  # el foco no son cursos: se conserva el seguimiento de siempre
        words = set(tokenize(normalize(message)))
        other = words & NOT_A_COURSE_WORDS
        titles = {w for r in focus for w in tokenize(normalize(r.title))}
        return bool(other - titles) and not words & COURSE_WORDS

    @staticmethod
    def _only_asks_dates(attrs: list[str], message: str) -> bool:
        words = set(tokenize(normalize(message)))
        return bool(words) and set(attrs) <= {"duracion", "fechas"} and words <= BARE_DATE_WORDS

    def _unavailable_attribute(
        self, attrs: list[str], u: Understanding, hits: list[Hit], current: Profile, message: str = ""
    ) -> AdvisorReply | None:
        top = hits[0] if hits else None
        if (
            top is not None
            and top.record.status == "verified"
            and top.score >= ANSWER_THRESHOLD
            and all(record_covers_attribute(top.record, a, self.kb) for a in attrs)
        ):
            return None  # la ficha trata ese dato (p. ej. fechas de evaluación en la FAQ)
        attr_terms = {
            t for a in attrs for p in self.kb.intents.attribute_lexicon.get(a, []) for t in content_tokens(p)
        }
        ranked = self.recommender.rank(current, goal="unknown")
        # «¿Cuál es el horario del curso de redes?»: el título publicado nombra el curso aunque la búsqueda priorice la
        # ficha genérica de «sin calendario»; va antes que una coincidencia parcial con otra ficha.
        subject = (ranked[0].record if ranked else None) or (self._course_by_title(message, attr_terms) if message else None)
        if subject is None:
            subject = self._confirmed_subject(hits, attr_terms, message)
        if subject is not None and subject.category == "convenio" and not glue.mentions_agreement(message):
            # «¿Cuánto cuesta el envío del certificado a Trujillo?»: la ciudad no es el convenio de La Libertad.
            subject = None
        if subject is not None:
            lines = [self._attribute_line(subject, a, u) for a in u.attributes]
            if any(ok for _, ok in lines):  # responde lo publicado (p. ej. horario) y aclara lo faltante (p. ej. precio)
                return self._followup([subject], u)
        elif (
            self.kb.catalog is not None
            and not self.kb.catalog.catalog.is_expired(datetime.now(UTC))
            and (self._only_asks_dates(attrs, message) or (
                not current.specific_topics(self.generic)
                and (bool(current.topics & {"cursos", "capacitacion", "formacion", "modalidades"})
                     or bool(set(tokenize(normalize(message))) & {"curso", "cursos", "capacitacion", "capacitaciones"}))
            ))
        ):
            courses = [
                r for r in self.kb.records
                if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
            ][:5]
            if courses and any(self._attribute_line(c, a, u)[1] for c in courses for a in u.attributes):
                return self._followup(courses, u)
        # Con catálogo vigente cargado, no contradecir al catálogo diciendo «no tengo la lista de cursos».
        if (
            attrs[0] == "contenido"
            and self.kb.catalog is not None
            and not self.kb.catalog.catalog.is_expired(datetime.now(UTC))
        ):
            answer = (
                "No tengo el temario disponible para esa consulta. "
                f"Un asesor puede confirmártelo por WhatsApp al {self.contact.phone} o en {self.contact.email}."
            )
            sources: list[SourceRef] = []
            if subject is not None:
                answer += f"\n\n¿Quieres que te cuente más sobre «{subject.title}»?"
                sources.append(self._source(subject))
            return self._reply(
                answer=answer,
                intent="unavailable_info",
                match_level="media" if sources else "ninguna",
                abstained=True,
                sources=sources,
                missing_data=["temario"],
            )
        unavailable = self.kb.unavailable_record(attrs[0])
        if unavailable is None:
            return None
        answer = unavailable.answer
        sources: list[SourceRef] = []
        if subject is not None:
            answer += f"\n\n¿Quieres que te cuente más sobre «{subject.title}»?"
            sources.append(self._source(subject))
        return self._reply(
            answer=answer,
            intent="unavailable_info",
            match_level="media",
            abstained=True,
            sources=sources,
            missing_data=[unavailable.title.lower()],
        )

    # ------------------------------------------------------------------ solicitudes comerciales
    def _private_quote(self) -> AdvisorReply:
        return self._reply(
            answer=(
                "No tengo acceso a cotizaciones emitidas ni a datos de clientes, así que no puedo consultarlas. "
                f"Para revisar una cotización que ya recibiste, comunícate con el asesor que te atendió por WhatsApp: {self.contact.quote_url}."
            ),
            intent="quote_request",
            match_level="ninguna",
            abstained=True,
            missing_data=["las cotizaciones emitidas solo las consulta un asesor autorizado"],
        )

    def _quote(self, profile: Profile, focus: list[KnowledgeRecord], hits: list[Hit]) -> AdvisorReply:
        ranked = (
            self.recommender.rank(profile, goal="unknown") if (profile.topics or profile.objectives) else []
        )
        subject = ranked[0].record if ranked else (focus[0] if focus else None)
        if subject is None and hits and hits[0].record.recommendable and hits[0].score >= ANSWER_THRESHOLD:
            subject = hits[0].record
        rules = self.kb.intents.quote
        if subject is None:
            return self._reply(
                answer=f"{QUOTE_INTRO} Para pedir una cotización, escribe a un asesor por WhatsApp: {self.contact.quote_url}.",
                intent="quote_request",
                match_level="baja",
                needs_clarification=True,
                clarification_question=(
                    "¿Para qué curso o capacitación necesitas la información? Por ejemplo: un curso, "
                    "una capacitación para tu personal o una asesoría."
                ),
                missing_data=["curso o capacitación de interés"],
            )
        checklist = self.recommender.checklist_for(subject, profile)
        answer = (
            f"{QUOTE_INTRO}\nPara pedir una cotización de «{subject.title}», escribe a un asesor por WhatsApp: {self.contact.quote_url}.\n"
            f"{rules.checklist_label}: {'; '.join(checklist)}."
        )
        if subject.public_price:
            answer += f"\nComo referencia, el catálogo publica: {subject.public_price}."
        return self._reply(
            answer=answer,
            intent="quote_request",
            match_level="media",
            sources=[self._source(subject)],
            missing_data=["precio: lo cotiza un asesor", *checklist],
        )

    # ------------------------------------------------------------------ contexto
    def _merge_profile(self, current: Profile, users: list[str]) -> tuple[Profile, bool]:
        profile = Profile(
            **{**current.__dict__, "topics": set(current.topics), "objectives": set(current.objectives)}
        )
        continued = False
        for older_text in reversed(users):
            if has_recommendation_cue(older_text, self.kb) or has_profile_slot(older_text, self.kb):
                profile.merge_from(extract_profile(self.corrected(older_text), self.kb), self.generic)
                continued = continued or has_recommendation_cue(older_text, self.kb)
        return profile, continued

    def _prior(self, state: ConversationState | None) -> _Prior | None:
        """Depura el estado recibido: solo claves del vocabulario y registros publicados verificados."""
        if state is None:
            return None
        rules = self.kb.intents
        profile = None
        if state.profile_age is not None:
            profile = Profile(
                topics={t for t in state.topics if t in rules.topic_lexicon},
                level=state.level if state.level in rules.level_lexicon else "desconocido",
                modality=state.modality if state.modality in rules.modality_lexicon else "cualquiera",
                audience=state.audience if state.audience in rules.audience_lexicon else "desconocido",
                goal=state.goal,
                objectives={o for o in state.objectives if o in rules.objective_lexicon},
            )
        focus: list[KnowledgeRecord] = []
        if state.focus_age is not None:
            focus = [r for r in (self.kb.get(x) for x in state.focus_ids) if r is not None and r.status == "verified"][:2]
        return _Prior(
            profile=profile,
            profile_age=state.profile_age if profile is not None else None,
            continued=state.cue_age is not None,
            cue_age=state.cue_age,
            focus=focus,
            focus_age=state.focus_age if focus else None,
            out_of_scope=state.out_of_scope,
            quote=state.quote,
            enrollment=state.enrollment,
            office_day=state.office_day,
        )

    def _is_every_course(self, ids: list[str]) -> bool:
        listing = self.kb.get("cat_listado_formacion")
        # También el orden: tras ordenar por duración, «el primero» no es el primero del catálogo.
        return listing is not None and listing.status == "verified" and ids == [
            r.id for r in self.kb.records
            if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
        ]

    def _next_state(
        self, message: str, prior: _Prior | None, quote: bool, profile: Profile | None, reply: AdvisorReply
    ) -> ConversationState:
        """Lo que el siguiente turno necesita saber de este, sin texto del usuario."""
        cue = has_recommendation_cue(message, self.kb)
        saved: Profile | None = None
        profile_age: int | None = None
        if profile is not None and (cue or has_profile_slot(message, self.kb)):
            saved, profile_age = profile, 0
        elif prior is not None and prior.profile is not None:
            profile_age = _older(prior.profile_age)
            saved = prior.profile if profile_age is not None else None
        cue_age = 0 if cue else (_older(prior.cue_age) if prior is not None else None)
        ids = [] if UNPUBLISHED_COURSE in reply.answer else ([r.id for r in reply.recommendations] or [s.id for s in reply.sources])
        if not ids and reply.needs_clarification and reply.context is not None:
            # «¿Tu consulta es sobre «Ubicación de la sede»?» → «sí»: la opción propuesta queda en foco y el «sí»
            # responde esa ficha (antes el foco quedaba vacío y se repetía la pregunta; prueba del 26/11/2026).
            ids = list(reply.context.focus_ids)
        focus_ids = [x for x in ids if (r := self.kb.get(x)) is not None and r.status == "verified"]
        # El estado solo guarda 2: tras una lista con TODOS los cursos, en el orden del catálogo, se recuerda el
        # listado; si no, «¿cuándo empiezan?» perdería los demás.
        if len(focus_ids) > 2 and reply.intent == "followup_attribute" and self._is_every_course(focus_ids):
            focus_ids = ["cat_listado_formacion"]
        focus_ids = focus_ids[:2]
        focus_age: int | None = 0 if focus_ids else None
        # Tras «no tengo ese curso» no se arrastra el anterior: «¿y cuánto dura?» no puede responder por otro.
        if not focus_ids and prior is not None and prior.focus and UNPUBLISHED_COURSE not in reply.answer:
            focus_age = _older(prior.focus_age)
            focus_ids = [r.id for r in prior.focus] if focus_age is not None else []
        cited_course = any((r := self.kb.get(s.id)) is not None and r.stable_id is not None for s in reply.sources)
        enrollment = (
            (reply.intent == "enrollment_request" or any(s.id == "proceso_matricula_pasos" for s in reply.sources))
            and not cited_course
        )
        office_day = None
        if any(s.id == "horario_atencion" for s in reply.sources):
            day_key = extract_office_day_key(message)
            if day_key is not None:
                office_day = day_key
            elif prior is not None and prior.office_day is not None and glue.names_only_an_hour(message):
                office_day = prior.office_day
        return ConversationState(
            topics=sorted(saved.topics)[:8] if saved else [],
            objectives=sorted(saved.objectives)[:8] if saved else [],
            level=saved.level if saved else "desconocido",
            modality=saved.modality if saved else "cualquiera",
            audience=saved.audience if saved else "desconocido",
            goal=saved.goal if saved else "unknown",
            profile_age=profile_age,
            cue_age=cue_age,
            focus_ids=focus_ids,
            focus_age=focus_age,
            out_of_scope=(reply.abstained and not reply.sources and not reply.recommendations
                          and (reply.intent == "out_of_scope" or reply.answer.startswith(OUT_OF_SCOPE_OPENING))),
            quote=quote,
            enrollment=enrollment,
            office_day=office_day,  # type: ignore[arg-type]
        )

    def _names_antecedent(self, message: str) -> bool:
        """Marcador explícito («eso», «ese curso», «lo mismo»), no un simple «y…» que abre otra pregunta."""
        normalized = normalize(message)
        return any(contains_phrase(normalized, m) for m in self.kb.intents.reference_markers)

    def _previous_out_of_scope(self, users: list[str]) -> bool:
        earlier = [HistoryItem(role="user", content=t) for t in users[:-1]]
        previous = self._respond(users[-1], earlier, depth=1)
        return (previous.abstained and not previous.sources and not previous.recommendations
                and (previous.intent == "out_of_scope" or previous.answer.startswith(OUT_OF_SCOPE_OPENING)))

    def _focus(self, users: list[str]) -> list[KnowledgeRecord]:
        """Opciones a las que remite «eso»: se recalculan ejecutando el motor sobre turnos anteriores."""
        for i in range(len(users) - 1, -1, -1):
            earlier = [HistoryItem(role="user", content=t) for t in users[:i]]
            previous = self._respond(users[i], earlier, depth=1)
            ids = [r.id for r in previous.recommendations] or [s.id for s in previous.sources]
            records = [r for r in (self.kb.get(x) for x in ids) if r is not None and r.status == "verified"]
            if records:
                return records[:2]
        return []

    # ------------------------------------------------------------------ API pública
    def chat(
        self, message: str, history: list[HistoryItem] | None = None, state: ConversationState | None = None
    ) -> AdvisorReply:
        reply = self._chat_reply(message, history, state)
        for item in (reply, reply.fallback):
            if item is not None:
                item.suggestions = self._without_asked(message, self._suggest(item))
        return reply

    @staticmethod
    def _without_asked(message: str, suggestions: list[Suggestion]) -> list[Suggestion]:
        """No se vuelve a proponer lo que la persona acaba de preguntar («¿cuál es la modalidad?» → sin «modalidad»)."""
        asked = normalize(message)
        topics: dict[Suggestion, tuple[str, ...]] = {
            "schedule": ("horario", "hora ", "cuando", "inicio", "empieza", "inicia", "fecha"),
            "modality": ("modalidad", "virtual", "presencial", "semipresencial", "hibrido"),
            "compare": ("compar", "diferenci"),
            "price": ("precio", "cuesta", "costo", "cuanto"),
            "syllabus": ("temario", "contenido", "silabo", "syllabus", "temas"),
            "certificate": ("certificad", "diploma", "constancia"),
            "recommend": ("recomiend", "sugier", "cual elegir", "ayudame a elegir"),
        }
        return [x for x in suggestions if not any(word in f"{asked} " for word in topics.get(x, ()))]

    def _suggest(self, reply: AdvisorReply) -> list[Suggestion]:
        """Siguientes pasos como claves cerradas, según el curso en foco y lo que la respuesta ya dijo.

        Sin curso en foco, en aclaraciones, abstenciones de seguridad o fuera de alcance no se propone nada: la
        interfaz decide entonces con su respaldo. Nunca se proponen datos que la ficha publicada no pueda dar.
        """
        if reply.needs_clarification or reply.intent in {"out_of_scope", "sensitive_request", "human_handoff", "clarification",
                                                         "greeting", "farewell", "thanks", "capabilities"}:
            return []
        ids = reply.state.focus_ids if reply.state is not None else []
        focus = [r for r in (self.kb.get(i) for i in ids) if r is not None and r.status == "verified"]
        if not focus:
            return []
        if reply.intent == "acknowledgement":
            # Solo la cortesía que ya pregunta qué aclarar o qué ver; «no», «jaja» o «perdón» no llevan botones.
            if reply.answer in (*glue.ACK_WITH_FOCUS, *glue.CONFUSED_WITH_FOCUS):
                return ["schedule", "modality", "enrollment"]
            return []
        courses = [r for r in self.kb.records if r.source.kind == "catalogo_laravel" and r.status == "verified"
                   and r.kind in {"course", "training_program"}]
        if len(focus) == 1 and focus[0].id == "cat_listado_formacion":
            return ["compare", "schedule", "enrollment"] if len(courses) >= 2 else ["schedule", "enrollment"]
        if len(focus) == 1 and focus[0] in courses:
            text = normalize(reply.answer)
            course = focus[0]
            out: list[Suggestion] = []
            if "horario" not in text:
                out.append("schedule")
            if "modalidad" not in text:
                out.append("modality")
            out.append("enrollment")
            if len(courses) >= 2:
                out.append("compare")
            if course.syllabus and "temario" not in text and len(out) < 4:
                out.append("syllabus")
            if course.certification and "certificad" not in text and len(out) < 4:
                out.append("certificate")
            return out[:4]
        if len(focus) >= 2 and all(r in courses for r in focus):
            return ["compare", "schedule", "enrollment"]
        return []

    def _should_use_grounded_gemini(self, message: str, reply: AdvisorReply, profile: Profile) -> bool:
        """Decide si invocar Gemini grounded según `gemini.mode` (`gemini_first` o `selective`)."""
        if self._safety(message) is not None or self._rules(message) is not None:
            return False
        # Un saludo o una cortesía nunca se redacta: «Hola, ¿qué tal? Quería hacer unas consultas» se partía en dos
        # «preguntas» por la coma y terminaba en una redacción con horarios y canales (medido 03/12/2026).
        if reply.intent in _COURTESY_INTENTS:
            return False
        # Una afirmación contrastada con la ficha (fechas, duraciones, cruces) ya tiene cálculo exacto.
        if self._course_claims(message) is not None:
            return False
        if self.gemini is not None and self.gemini.mode == "gemini_first":
            # Fast-paths deterministas que no deben delegarse a un LLM: cortesía pura, horario en vivo/feriados,
            # transparencia del asistente y tarjetas públicas del equipo (Laravel activa `miembros: true`).
            if glue.classify(message) in {"ack", "laugh", "empty", "rude", "time", "english", "foreign"}:
                return False
            if evaluate_office_hours_query(message) is not None:
                return False
            return not (glue.is_identity_question(message) or glue.is_data_sharing_question(message) or glue.asks_trust_reliability(message) or glue.asks_when_unknown(message) or glue.asks_public_team(message))
        about_reply = self._about(message)
        if about_reply is not None:
            parts_multi = [p.strip(" ,.") for p in SEVERAL_QUESTIONS.split(message)]
            parts_multi = [p for p in parts_multi if p and content_tokens(p)]
            multi_conj = bool(
                re.search(r"\b(?:y\s+ademas|y\s+tambien|ademas\s+saber|tambien\s+saber)\b", normalize(message))
            )
            if not (
                multi_conj
                and len(parts_multi) >= 2
                and not about_reply.abstained
                and about_reply.intent == "contact_info"
            ):
                return False
        if reply.intent == "followup_attribute" and reply.match_level == "alta" and not reply.abstained:
            return False
        parts = [p.strip(" ,.") for p in SEVERAL_QUESTIONS.split(message)]
        parts = [p for p in parts if p and content_tokens(p)]
        # Comparación de cursos y ficha directa de un curso nombrado: el motor local ya da todos los cursos y campos exactos.
        # Con más preguntas en el mensaje, nombrar un curso no basta para darlo por resuelto.
        if not reply.abstained and not reply.needs_clarification and len(reply.sources) >= len(parts):
            if glue.comparison_kind(message) is not None and reply.sources:
                return False
            if len(reply.sources) == 1 and self._course_by_title(self.corrected(message), set()) is not None:
                return False
        if len(parts) >= 2 and len(reply.sources) < len(parts):
            return True
        if (
            reply.intent == "course_recommendation"
            and not reply.abstained
            and reply.recommendations
            and (profile.has_catalog_preferences() or len(tokenize(message)) >= 6)
        ):
            return True
        if reply.needs_clarification:
            return True
        if reply.intent == "out_of_scope":
            return True
        return reply.match_level == "baja" and not reply.abstained

    @staticmethod
    def _profile_summary(profile: Profile) -> dict[str, object]:
        summary: dict[str, object] = {}
        if profile.modality != "cualquiera":
            summary["modalidad_preferida"] = profile.modality
        if profile.time_preference != "cualquiera":
            summary["franja_horaria"] = profile.time_preference
        if profile.duration_preference != "cualquiera":
            summary["duracion_preferida"] = profile.duration_preference
        if profile.urgency:
            summary["urgencia_inicio"] = True
        if profile.certificate_preference != "cualquiera":
            summary["certificado_preferido"] = profile.certificate_preference
        if profile.audience != "desconocido":
            summary["publico"] = profile.audience
        if profile.level != "desconocido":
            summary["nivel"] = profile.level
        if profile.objectives:
            summary["objetivos"] = sorted(profile.objectives)[:4]
        return summary

    def _grounded_context_records(self, message: str, state: ConversationState | None) -> list[KnowledgeRecord]:
        """Reúne las fichas verificadas para grounding: base completa en `full_context`, o top-10 en modo acotado."""
        full_context = self.gemini is not None and self.gemini.full_context
        limit = self.gemini.max_sources if (self.gemini is not None and full_context) else 10
        ordered: list[KnowledgeRecord] = []
        seen: set[str] = set()

        def add(record: KnowledgeRecord | None) -> None:
            if record is not None and record.status == "verified" and record.id not in seen and len(ordered) < limit:
                seen.add(record.id)
                ordered.append(record)

        if state is not None:
            for fid in state.focus_ids:
                add(self.kb.get(fid))
        if full_context:
            for course in self._published_courses():
                add(course)
            for record in self.kb.records:
                if record.status == "verified" and record.source.kind != "catalogo_laravel":
                    add(record)
            return ordered

        for course in self._published_courses()[:4]:
            add(course)
        for part in SEVERAL_QUESTIONS.split(message):
            part = part.strip(" ,.")
            if part and content_tokens(part):
                for hit in self.retrieve(part, limit=2):
                    add(hit.record)
        for hit in self.retrieve(message, limit=4):
            add(hit.record)
        for core_id in ("horario_atencion", "faq_medios_pago", "faq_comprobantes", "contacto_canales", "ubicacion_sede"):
            add(self.kb.get(core_id))
        return ordered

    def _interpretable(self, message: str, reply: AdvisorReply, *, clarification: bool = False) -> bool:
        """Respuestas que el intérprete puede revisar. Quedan fuera las que ya resuelven reglas exactas y seguras.

        Medido el 03/12/2026 contra Azure (examen de 120): revisar todo empeoraba. Por eso no se revisan las
        abstenciones de un dato no publicado (la IA las cambiaba por una ficha genérica que no responde) ni las
        preguntas que nombran un curso publicado (las cambiaba por la ficha general de modalidades o certificados).
        """
        if self.gemini is None or not self.gemini.interpreter_enabled:
            return False
        # Una aclaración solo se revisa justo antes de redactarla (ver _chat_reply).
        if reply.intent in _NOT_INTERPRETED_INTENTS and not (clarification and reply.intent == "clarification"):
            return False
        # Excepción: «No encontré un curso sobre ese tema» sí se revisa, porque la búsqueda por palabras no relaciona
        # «computación» con «Ofimática»; ahí solo se acepta un curso publicado (ver _interpreted).
        if reply.abstained and reply.intent in {"unavailable_info", "unverified_info"} and UNPUBLISHED_COURSE not in reply.answer:
            return False
        if self._course_by_title(self.corrected(message), set()) is not None:
            return False
        if self._safety(message) is not None or self._rules(message) is not None or self._course_claims(message) is not None:
            return False
        if glue.classify(message) in {"ack", "laugh", "empty", "rude", "time", "english", "foreign"}:
            return False
        if evaluate_office_hours_query(message) is not None:
            return False
        return not (
            glue.is_identity_question(message)
            or glue.is_data_sharing_question(message)
            or glue.asks_trust_reliability(message)
            or glue.asks_when_unknown(message)
            or glue.asks_public_team(message)
        )

    def _interpreted(
        self, message: str, reply: AdvisorReply, state: ConversationState | None, *, clarification: bool = False
    ) -> tuple[AdvisorReply, bool]:
        """Fase 3: la IA elige la ficha que responde; si no coincide con la del motor, responde con el texto de esa ficha.

        La IA nunca escribe el texto visible: solo elige entre fichas oficiales (verificadas o «no publicado»). Si no
        está disponible, tarda o duda, queda la respuesta local. Devuelve (respuesta, la IA la juzgó fuera de alcance).
        """
        if not self._interpretable(message, reply, clarification=clarification):
            return reply, False
        # Seguimiento del curso en foco («¿es virtual?»): el motor ya responde con la ficha de ese curso.
        if reply.intent == "followup_attribute" and state is not None and state.focus_ids:
            return reply, False
        assert self.gemini is not None
        focus_titles = [
            r.title for fid in (state.focus_ids if state is not None else [])
            if (r := self.kb.get(fid)) is not None and r.status == "verified"
        ]
        candidates = [r for r in self.kb.records if r.status in {"verified", "unavailable"}]
        proposed = [s.id for s in reply.sources][:3] if not reply.needs_clarification else []
        interpretation = self.gemini.interpret(
            message, candidates, focus_titles=focus_titles or None, proposed_ids=proposed or None,
            proposed_answer=reply.answer if proposed else None,
            timeout_seconds=self.gemini.interpreter_timeout_seconds,
        )
        if interpretation is None:
            return reply, False
        local_ids = {s.id for s in reply.sources} | {r.id for r in reply.recommendations}
        if UNPUBLISHED_COURSE in reply.answer:
            local_ids = set()  # sus fuentes son alternativas ofrecidas, no la respuesta
        if interpretation.out_of_scope:
            if reply.intent == "out_of_scope" or reply.abstained:
                return reply, True
            logger.info("llm.interpret decision=fuera_de_alcance local=%s", reply.intent)
            out = self._off_topic(message)
            out.state = reply.state
            out.interpreted = "fuera_de_alcance"
            return out, True
        if interpretation.record_id is None or interpretation.record_id in local_ids:
            return reply, False
        record = self.kb.get(interpretation.record_id)
        if record is None:
            return reply, False
        # Tras «no encontré un curso sobre ese tema» solo vale un curso publicado o el asesoramiento («tengo un taller
        # de costura y quiero que crezca» → asesoramiento empresarial), no una ficha genérica cualquiera.
        if UNPUBLISHED_COURSE in reply.answer and record not in self._published_courses() and record.category != "asesoramiento":
            return reply, False
        if record.status == "unavailable":
            # Cambiar una respuesta verificada por «ese dato no se publica» casi siempre empeora (medido: «quiero
            # separar mi vacante» perdía los pasos de la matrícula). Solo se acepta si el motor no tenía fuentes.
            if reply.abstained or reply.sources:
                return reply, False
            hit = Hit(record=record, score=ANSWER_THRESHOLD)
            out = self._abstain_with_context(hit, [hit])
        else:
            out = self._reply(
                answer=record.answer,
                intent=CATEGORY_INTENTS[record.category],
                match_level="media",
                sources=[self._source(record)],
                context=reply.context,
            )
        logger.info("llm.interpret decision=cambio local=%s", reply.intent)
        out.interpreted = "cambio"
        if reply.state is not None:
            # Solo una ficha verificada puede quedar en foco: con otra, Laravel descarta el estado completo.
            focus = [record.id] if record.status == "verified" else []
            out.state = reply.state.model_copy(update={"focus_ids": focus, "focus_age": 0 if focus else None})
        return out, False

    def _chat_reply(
        self, message: str, history: list[HistoryItem] | None, state: ConversationState | None
    ) -> AdvisorReply:
        reply = self._respond(message, history or [], depth=0, state=state)
        if self.gemini is None:
            return self._requested_detail(message, reply)
        if self.gemini.grounded:
            profile = extract_profile(self.corrected(message), self.kb)
            if state is not None:
                prior = self._prior(state)
                if prior is not None and prior.profile is not None:
                    profile.merge_from(prior.profile, self.generic)
            if not self._should_use_grounded_gemini(message, reply, profile):
                return self._requested_detail(message, self._interpreted(message, reply, state)[0])
            pre_draft = reply.needs_clarification or reply.intent == "out_of_scope" or UNPUBLISHED_COURSE in reply.answer
            draft_budget: float | None = None
            if pre_draft and self._interpretable(message, reply, clarification=True):
                started = time.monotonic()
                # Antes de redactar, la IA decide si es de Horus: fuera de alcance → aviso local; una ficha clara → su
                # texto verificado. Solo si duda se redacta (medido: redactar lo ajeno citaba la descripción de Horus).
                interpreted, out_of_scope = self._interpreted(message, reply, state, clarification=True)
                if out_of_scope or interpreted is not reply:
                    return self._requested_detail(message, interpreted)
                # Lo que el motor juzgó ajeno no se redacta (medido 03/12/2026: «¿dan soporte técnico a empresas?» o
                # «mi internet está lento» terminaban en una redacción que ofrecía servicios o consejos ajenos).
                if reply.intent == "out_of_scope":
                    return self._requested_detail(message, reply)
                # Intérprete y redacción seguidos comparten el presupuesto de IA de la consulta.
                draft_budget = self.gemini.llm_budget_seconds - (time.monotonic() - started)
                if draft_budget < 1.0:
                    return self._requested_detail(message, reply)
            records = self._grounded_context_records(message, state)
            focus_titles = [
                r.title for fid in (state.focus_ids if state is not None else [])
                if (r := self.kb.get(fid)) is not None and r.status == "verified"
            ]
            pre_recs = [
                {"id": rec.id, "titulo": rec.title, "motivo": rec.reason}
                for rec in reply.recommendations[:3]
            ]
            pre_reasons = {rec.id: rec.reason for rec in reply.recommendations}
            catalog_version = (
                self.kb.catalog.catalog.catalog_version if self.kb.catalog is not None else None
            )
            unavailable_topics = tuple(
                r.title for r in self.kb.records if r.status == "unavailable"
            )[:15]
            grounded = self.gemini.respond(
                message,
                records,
                office_status=current_office_status(),
                focus_titles=focus_titles,
                profile_summary=self._profile_summary(profile) or None,
                suggested_recommendations=pre_recs or None,
                unavailable_topics=unavailable_topics or None,
                catalog_version=catalog_version,
                contact=self.contact,
                budget_seconds=draft_budget,
            )
            if grounded is None:
                return self._requested_detail(message, reply)
            by_id = {r.id: r for r in records}
            cited_records = [by_id[sid] for sid in grounded.source_ids if sid in by_id]
            rec_records = [by_id[rid] for rid in grounded.recommended_ids if rid in by_id]
            for r in rec_records:
                if all(c.id != r.id for c in cited_records):
                    cited_records.append(r)
            match_level: MatchLevel = (
                "ninguna"
                if grounded.intent == "out_of_scope"
                else ("alta" if not grounded.abstained and cited_records else "media")
            )
            out = self._reply(
                answer=grounded.answer,
                intent=grounded.intent,
                match_level=match_level,
                abstained=grounded.abstained,
                sources=[self._source(r) for r in cited_records],
                recommendations=[
                    self._recommendation(Hit(record=r, score=0.9), reason=pre_reasons.get(r.id))
                    for r in rec_records
                ],
                context=reply.context,
            )
            if reply.state is not None:
                new_focus = [r.id for r in (rec_records or cited_records)][:2]
                out.state = reply.state.model_copy(
                    update={"focus_ids": new_focus or reply.state.focus_ids, "focus_age": 0 if new_focus else reply.state.focus_age}
                )
            out.generator = f"{self.gemini.provider}_cache" if grounded.from_cache else self.gemini.provider  # type: ignore[assignment]
            out.fallback = self._requested_detail(message, reply)
            return out

        institutional = len(reply.sources) == 1 and (record := self.kb.get(reply.sources[0].id)) is not None and record.general_information and record.kind == "info"
        if reply.abstained or reply.recommendations or institutional or any(s.id == "convenios_resumen" for s in reply.sources):
            return self._requested_detail(message, reply)
        if self._safety(message) is not None or self._rules(message) is not None:
            return self._requested_detail(message, reply)
        understanding = understand(self.corrected(message), self.kb)
        if understanding.attributes or understanding.quote or understanding.referential or history or state:
            return self._requested_detail(message, reply)
        hits = self.retrieve(message, limit=12)
        records = [h.record for h in hits if h.record.status == "verified" and h.score >= CLARIFY_THRESHOLD]
        rid = self.gemini.select(message, records)
        record = next((r for r in records if r.id == rid), None)
        if record is None:
            return self._requested_detail(message, reply)
        selected = self._reply(
            answer=record.answer,
            intent=CATEGORY_INTENTS[record.category],
            match_level="media",
            sources=[self._source(record)],
            context=reply.context,
        )
        if reply.state is not None:
            selected.state = reply.state.model_copy(update={"focus_ids": [record.id], "focus_age": 0})
        return self._requested_detail(message, selected)

    def _requested_detail(self, message: str, reply: AdvisorReply) -> AdvisorReply:
        """Responde con el fragmento necesario; amplía a petición explícita desde la misma fuente."""
        if reply.abstained or reply.needs_clarification or len(reply.sources) != 1:
            return reply
        record = self.kb.get(reply.sources[0].id)
        if record is None or record.status != "verified" or not record.detail_answer:
            return reply
        if any(contains_phrase(normalize(message), cue) for cue in (
            "detalles", "mas detalles", "explicame", "que incluye", "en que consiste", "informacion detallada", "informacion completa",
            "compara", "comparar", "comparame", "diferencia", "diferencias", "resumen de los cursos",
            # Ronda 3 (29/11/2026): pedir información de un curso da su ficha completa, no solo el resumen.
            "informacion", "info", "hablame", "cuentame", "quiero saber",
        )):
            document = self.kb.documents_by_source.get(record.id)
            if record.stable_id is not None and record.detail_answer != record.answer and not glue.asks_syllabus(message):
                # «Dame los detalles del curso de Matemática»: la ficha completa (resumen, modalidad, duración, inicio,
                # horario, certificado y temario), sin repetir la descripción ni pegar el texto suelto de inscripción.
                full_detail = record.detail_answer
                if record.syllabus and record.syllabus not in full_detail:
                    full_detail = f"{full_detail} {record.syllabus}"[:1500]
                return reply.model_copy(update={"answer": full_detail})
            if document is not None and document.fragments:
                if reply.answer in {f.answer for f in document.fragments} and document.fragments[0].answer != record.answer:
                    return reply
                if document.fragments[0].answer != record.answer and not document.fragments[0].text.lower().startswith("modalidad:"):
                    return reply.model_copy(update={"answer": document.fragments[0].answer})
            return reply.model_copy(update={"answer": record.detail_answer})
        if reply.answer != record.answer or record.stable_id is not None or record.id == "cat_listado_formacion":
            return reply
        specific = set(content_tokens(message)) - set(content_tokens(record.title + " " + record.answer))
        if record.id in {"redes_sociales", "politica_devoluciones", "libro_reclamaciones", "politica_privacidad", "ubicacion_sede"}:
            if specific & set(content_tokens(record.detail_answer)):
                return reply.model_copy(update={"answer": record.detail_answer})
            return reply
        sentences = [s.strip() for s in split_sentences(record.detail_answer) if 10 <= len(s.strip()) <= 600]
        # «Más información en la página…» solo remite a otra parte: como respuesta única no dice nada.
        sentences = [s for s in sentences if not s.startswith(("Más información", "Puedes conocer más"))]
        best = max(sentences, key=lambda s: len(specific & set(content_tokens(s))), default="")
        if best and specific & set(content_tokens(best)):
            return reply.model_copy(update={"answer": best})
        return reply

    def _respond(
        self, message: str, history: list[HistoryItem], depth: int, state: ConversationState | None = None
    ) -> AdvisorReply:
        users = [h.content for h in history if h.role == "user"][-MAX_CONTEXT_TURNS:]
        # El historial, si llega, manda; el estado estructurado lo sustituye cuando el cliente no guarda texto.
        prior = self._prior(state) if depth == 0 and not users else None
        message = glue.strip_filler(message)  # «hola pe», «oe causa qué cursos hay»
        early = self._safety(message) or self._about(message) or self._course_claims(message) or self._rules(message)
        if early is None:
            # También en los turnos que se reconstruyen desde el historial: así «el primero» deja el mismo foco
            # con el historial que con el estado.
            early, message = self._glue(message, users, prior)
        if early is None and not content_tokens(message):
            early = self._clarify([])
        if early is not None:
            if depth == 0 and (glue.asks_location(message) or glue.asks_office_hours(message)):
                early = self._several_questions(message, early)  # «¿Dónde están ubicados? ¿Entregan certificado?»
            if depth == 0:
                early.state = self._next_state(message, prior, False, None, early)
            return early

        corrected = self.corrected(message)
        u = understand(corrected, self.kb)  # sobre el texto corregido: "cotisasion" -> "cotizacion"
        if u.topic_change:
            users = []  # "ahora otra cosa…": el contexto anterior se descarta
            prior = None
        has_context = bool(users) or prior is not None
        if not has_context:
            # Sin conversación previa a la que remitir: responder por una palabra suelta sería adivinar.
            tokens = set(content_tokens(message))
            if (tokens & HELP_REQUEST and tokens <= HELP_REQUEST | COURTESY_FILLER) or (
                    self._names_antecedent(message) and tokens <= GENERIC_REQUEST | COURTESY_FILLER):
                reply = self._clarify([])
                if depth == 0:
                    reply.state = self._next_state(message, None, u.quote, None, reply)
                return reply
        current = extract_profile(corrected, self.kb)
        if prior is not None:
            profile = Profile(**{**current.__dict__, "topics": set(current.topics), "objectives": set(current.objectives)})
            if prior.profile is not None:
                profile.merge_from(prior.profile, self.generic)
            continued = prior.continued
        else:
            profile, continued = self._merge_profile(current, users)
        current_specific = bool(current.specific_topics(self.generic))
        wants_detail_followup = len(tokenize(message)) <= 8 and any(
            contains_phrase(normalize(message), cue)
            for cue in ("detalles", "mas detalles", "dame detalles", "dame mas detalles", "de que trata", "de que tratan", "en que consiste", "que incluye")
        )
        focus: list[KnowledgeRecord] = []
        words = set(tokenize(normalize(corrected)))
        if (depth == 0 and has_context and not u.attributes and words & {"horario", "horarios"}
                and words <= {"y", "el", "su", "cual", "es", "que", "horario", "horarios", "de", "los", "sus", "son"}):
            # «horario» u «orario» solo, con un curso en foco: el horario de ese curso (no el de atención).
            prior_focus = list(prior.focus) if prior is not None else self._focus(users)
            if any(r.stable_id is not None or r.id == "cat_listado_formacion" for r in prior_focus):
                u = replace(u, attributes=("fechas",))
        if depth == 0 and has_context and not current_specific and (u.attributes or u.quote or u.referential or wants_detail_followup):
            focus = list(prior.focus) if prior is not None else self._focus(users)
            # «¿Cuál es el horario del curso de comunicación?»: si el mensaje nombra otro curso publicado, manda ese
            # curso, no el tema del turno anterior.
            named = self._course_by_title(corrected, set()) if u.attributes else None
            if named is not None and all(r.id != named.id for r in focus):
                focus = [named]
            # Fechas, duración, precio, cupos, requisitos o temario son datos de un curso: una ficha institucional en
            # foco (p. ej. el horario de atención) no se presenta como «curso» con esos datos.
            if set(u.attributes) & COURSE_ONLY_ATTRIBUTES and not u.quote:
                focus = [r for r in focus if r.stable_id is not None or r.id == "cat_listado_formacion"]
        if prior is not None:
            previous_quote = prior.quote
        else:
            previous_quote = bool(users) and understand(self.corrected(users[-1]), self.kb).quote
        if (depth == 0 and has_context and not focus and not current_specific and self._names_antecedent(message)
                and (prior.out_of_scope if prior is not None else self._previous_out_of_scope(users))):
            # «¿Y eso lo hacen para casas?» tras un tema fuera de alcance: no se responde por palabras sueltas.
            reply = self._out_of_scope()
        else:
            shortcut = self._course_shortcuts(message, users, prior) if depth == 0 else None
            reply = shortcut or self._decide(message, corrected, u, current, profile, continued, focus, previous_quote)
            if depth == 0 and not focus and shortcut is None:
                reply = self._several_questions(message, reply)
            if depth == 0 and reply.intent == "followup_attribute":
                reply = self._course_plus_info(message, reply)
            if depth == 0 and has_context and not focus and not u.topic_change:
                reply = self._stay_on_topic(reply, message, list(prior.focus) if prior is not None else self._focus(users))
        # «¿Tienen el curso de contabilidad?»: antes de pedir una aclaración se dice que ese curso no está.
        if depth == 0 and reply.intent == "clarification" and self._names_unpublished_course(message):
            reply = self._unpublished_topic("learn", message)
        if depth == 0 and reply.intent == "clarification" and not focus:
            reply = self._classifier_fallback(message, reply)
        # Mensajes muy largos terminados en una pregunta concreta (#239): si el relleno diluyó la búsqueda,
        # resolver directamente la última cláusula interrogativa.
        if depth == 0 and (reply.abstained or reply.needs_clarification or not reply.sources):
            trailing_clause = glue.final_question_clause(message)
            if trailing_clause is not None and trailing_clause != message:
                clause_reply = self._respond(trailing_clause, history, depth=1, state=state)
                if not clause_reply.abstained and not clause_reply.needs_clarification and clause_reply.sources:
                    reply = clause_reply
        if depth == 0:
            reply.state = self._next_state(message, prior, u.quote, profile, reply)
            reply.context = ConversationContext(
                turns_considered=len(users) if prior is None else 1,
                topics=sorted(profile.topics),
                level=None if profile.level == "desconocido" else profile.level,
                modality=None if profile.modality == "cualquiera" else profile.modality,
                focus_ids=(reply.context.focus_ids if reply.needs_clarification and reply.context else [r.id for r in focus]),
                topic_changed=u.topic_change,
                referential=u.referential,
            )
        return reply

    def _institutional_fallback(self, hits: list[Hit], terms: set[str]) -> AdvisorReply:
        """«Necesito asesoría para mi empresa»: suena a pedir una recomendación, pero no hay curso que recomendar y la
        búsqueda ya encontró una ficha institucional verificada. Se responde con la búsqueda normal (con sus reglas de
        ambigüedad) en vez de una aclaración genérica (ensayo de la sustentación, 27/11/2026)."""
        top = hits[0] if hits else None
        if (top is None or top.record.source.kind == "catalogo_laravel" or top.record.status != "verified"
                or top.score < ANSWER_THRESHOLD):
            return self._clarify([])
        second = hits[1] if len(hits) > 1 else None
        if second is not None and top.score - second.score < 0.02 and second.record.category == top.record.category:
            # «Necesito asesoría»: educativa, empresarial y legal empatan; responde la ficha general de esa categoría
            # que coincide por frase («asesoría»), no la primera en orden alfabético.
            general = next((h for h in hits[:5] if h.phrase_hit and h.record.category == top.record.category
                            and h.record.status == "verified" and h.score >= ANSWER_THRESHOLD), None)
            if general is not None:
                return self._answer_from_hits([general], terms)
        return self._answer_from_hits(hits, terms)

    def _classifier_fallback(self, message: str, reply: AdvisorReply) -> AdvisorReply:
        """Antes de pedir aclaración: si el clasificador reconoce la ficha con confianza, responde con su texto exacto.
        Solo propone ids de knowledge.json; una ficha no verificada se abstiene como cualquier otra."""
        if self.classifier is None:
            return reply
        guess = self.classifier.predict(message)
        if (guess.label == CLASSIFIER_OTHER or guess.confidence < CLASSIFIER_MIN_CONFIDENCE
                or guess.margin < CLASSIFIER_MIN_MARGIN):
            return reply
        record = self.kb.get(guess.label)
        if record is None or record.superseded_by_catalog or record.stable_id is not None:
            return reply
        if record.status != "verified":
            return self._abstain_with_context(Hit(record=record, score=CLARIFY_THRESHOLD), [])
        return self._reply(
            answer=record.answer,
            intent=CATEGORY_INTENTS[record.category],
            match_level="media",
            sources=[self._source(record)],
        )

    def _verified_blocks(self, reply: AdvisorReply) -> list[str] | None:
        """Bloques de una respuesta que son, cada uno, el texto exacto de una ficha verificada citada (lo que Laravel
        acepta como contenido institucional sin reescribir). None si alguna parte no lo es."""
        if reply.abstained or reply.needs_clarification or not reply.sources or reply.recommendations:
            return None
        if reply.intent not in INFO_INTENTS:
            return None
        texts: set[str] = set()
        for source in reply.sources:
            record = self.kb.get(source.id)
            if record is None or record.status != "verified" or record.source.kind == "catalogo_laravel":
                return None
            for text in (record.answer, record.detail_answer):
                if not text:
                    continue
                texts.add(text)
                # Frases sueltas del texto verificado: Laravel las acepta con el mismo corte (10 a 600 caracteres).
                texts.update(s.strip() for s in split_sentences(text) if 10 <= len(s.strip()) <= 600)
        blocks = reply.answer.split("\n\n")
        return blocks if all(b in texts for b in blocks) else None

    def _several_questions(self, message: str, reply: AdvisorReply) -> AdvisorReply:
        """«¿Dónde están y cómo pago?»: cada pregunta se resuelve por separado y se unen las respuestas verificadas.

        Solo se combinan textos exactos de fichas verificadas (hasta tres bloques). Si alguna parte no tiene respuesta
        verificada (p. ej. el precio), se conserva la respuesta original: nunca se inventa la parte que falta.
        """
        if reply.intent not in INFO_INTENTS | {"clarification", "out_of_scope", "unavailable_info"}:
            return reply  # seguimiento de cursos, matrícula, recomendaciones: ya tienen su propio camino
        parts = [p.strip(" ,.") for p in SEVERAL_QUESTIONS.split(message)]
        parts = [p for p in parts if p and content_tokens(p)]
        if not 2 <= len(parts) <= 3:
            return reply
        generic_tail = re.compile(
            r"^(?:y\s+)?(?:me\s+|nos\s+|pueden\s+)?(?:asesor\w*|ayud\w*|orient\w*|atienden|hacen|que\s+hago|verdad|cierto|no|si)$"
        )
        if any(len(content_tokens(p)) <= 1 and generic_tail.match(normalize(p)) for p in parts[1:]):
            return reply
        blocks: list[str] = []
        sources: list[SourceRef] = []
        seen_advisory = False
        price_note = False
        for part in parts:
            partial = self._respond(part, [], depth=1)
            found = self._verified_blocks(partial)
            if found is None and "precio" in understand(self.corrected(part), self.kb).attributes:
                # El precio no se publica: se dice, en vez de responder solo la otra pregunta y callarlo.
                record = self.kb.get("no_disponible_precios")
                if record is None:
                    return reply
                price_note = True
                blocks.append(record.answer)
                continue
            if found is None:
                return reply
            part_has_advisory = any(
                (r := self.kb.get(s.id)) is not None and r.category == "asesoramiento" for s in partial.sources
            )
            if part_has_advisory and seen_advisory:
                return reply
            seen_advisory = seen_advisory or part_has_advisory
            for block in found:
                if block not in blocks:
                    blocks.append(block)
            for source in partial.sources:
                if all(s.id != source.id for s in sources):
                    sources.append(source)
        if len(blocks) < 2 or len(blocks) > 3 or not sources or (len(sources) <= len(reply.sources) and not price_note):
            return reply
        first = self.kb.get(sources[0].id)
        assert first is not None
        return self._reply(answer="\n\n".join(blocks), intent=CATEGORY_INTENTS[first.category], match_level="media",
                           sources=sources)

    def _course_plus_info(self, message: str, reply: AdvisorReply) -> AdvisorReply:
        """«¿Cuánto dura mate y cómo pago?»: al dato del curso se le suma la respuesta institucional de las otras partes.

        Cada bloque sigue siendo una línea de la ficha del curso o el texto exacto de una ficha verificada, hasta tres.
        """
        # «abstained» también marca la respuesta de curso que declara un dato sin publicar: la otra pregunta se
        # responde igual.
        if reply.needs_clarification or not reply.sources:
            return reply
        parts = [p.strip(" ,.") for p in SEVERAL_QUESTIONS.split(message)]
        parts = [p for p in parts if p and content_tokens(p)]
        if len(parts) < 2:
            return reply
        extra: list[str] = []
        sources = list(reply.sources)
        for part in parts:
            partial = self._respond(part, [], depth=1)
            found = self._verified_blocks(partial)
            if found is None or any(s.id == t.id for s in partial.sources for t in sources):
                continue
            records = [self.kb.get(s.id) for s in partial.sources]
            if not all(r is not None and r.category in {"contacto", "faq", "politica", "empresa"} for r in records):
                continue
            extra.extend(b for b in found if b not in extra)
            sources.extend(partial.sources)
        # El cierre genérico de contacto cede su sitio: cada dato pendiente ya dice que lo confirma un asesor.
        closing = {self.contact.confirm_line, self.contact.advisor_line}
        lines = [line for line in reply.answer.split("\n") if line and line not in closing]
        if not extra or len(lines) + len(extra) > 3:
            return reply
        return reply.model_copy(update={"answer": "\n\n".join([*lines, *extra]), "sources": sources})

    def _decide(
        self,
        message: str,
        corrected: str,
        u: Understanding,
        current: Profile,
        profile: Profile,
        continued: bool,
        focus: list[KnowledgeRecord],
        previous_quote: bool,
    ) -> AdvisorReply:
        plan = plan_query(corrected) if self.kb.catalog is not None else None
        planned_search = bool(plan and plan.recommend and plan.subject and not u.attributes and not u.quote)
        # El tema se busca solo con palabras que algún contenido indexado usa: el relleno conversacional
        # («relacionadas», «que me sirva», «me lo piden») no diluye la cobertura ni inventa un tema.
        topic = self._published_terms(plan.subject, corrected) if plan else ""
        unpublished = bool(planned_search and plan and content_tokens(plan.subject) and not content_tokens(topic))
        hits = self.retrieve(topic if planned_search and topic else message)
        terms = set(content_tokens(corrected))

        if terms & {"convenio", "convenios", "alianza", "alianzas"}:
            generic = {"convenio", "convenios", "alianza", "alianzas", "institucion", "instituciones",
                "colegio", "colegios", "profesionales", "horus", "group", "tienen", "tiene", "cuentan",
                "trabajan", "cuales", "cuantos", "actualmente", "lista", "listado", "son", "hay", "estrategicos",
                "interinstitucionales", "informacion", "saber", "con", "quien", "quienes", "vigente", "vigentes"}
            listing = self.kb.get("convenios_resumen")
            if listing is not None and listing.status == "verified" and not terms - generic:
                return self._reply(answer=listing.answer, intent="agreement_info", match_level="alta",
                    sources=[self._source(listing)])

        if glue.asks_nursing_agreements(corrected) and (nursing := self._nursing_agreements()) is not None:
            return nursing

        hits = self._disambiguate_agreements(corrected, hits)

        if hits and hits[0].score >= ANSWER_THRESHOLD and (
            terms & {"vigencia", "vence", "vencimiento", "vencen", "vigente"} or glue.mentions_validity(corrected)
        ):
            validity = self._agreement_validity(hits[0].record, corrected)
            if validity is not None:
                return validity

        # Pide un curso o un dato de un curso que no existe: no se contesta con otro curso del catálogo.
        if (
            not u.private_quote
            and (u.attributes or u.asked_modalities or (plan is not None and plan.goal == "learn"))
            and self._names_unpublished_course(corrected)
        ):
            return self._unpublished_topic("learn", message)

        # 2. Solicitudes comerciales.
        if u.private_quote:
            return self._private_quote()
        if u.quote or (previous_quote and (current.topics or current.objectives)):
            quote_profile = current if (current.topics or current.objectives) else profile
            return self._quote(quote_profile, focus, hits)

        # 3. Seguimiento sobre la opción anterior.
        names_other = bool(focus) and self._names_other_record(focus, hits)
        if focus and self._asks_about_something_else(focus, corrected):
            names_other = True
        if focus and u.attributes and (u.referential or u.short) and not names_other:
            return self._followup(focus, u)
        if (
            focus
            and not u.attributes
            and not u.quote
            and not names_other
            and not (plan and plan.subject)
            and len(tokenize(message)) <= 8
            and any(
                contains_phrase(normalize(message), cue)
                for cue in ("detalles", "mas detalles", "dame detalles", "dame mas detalles", "de que trata", "de que tratan", "en que consiste", "que incluye")
            )
        ):
            rec = focus[0]
            return self._reply(
                answer=rec.detail_answer or rec.answer,
                intent=CATEGORY_INTENTS[rec.category],
                match_level="media",
                sources=[self._source(rec)],
            )

        # 4. Atributo no publicado sobre un tema concreto.
        norm_msg = normalize(corrected)
        corporate_query = bool(
            set(norm_msg.split()) & {"empresarial", "empresariales", "empresas", "colaboradores", "personal", "inhouse", "trabajadores"}
            or contains_phrase(norm_msg, "in house")
            or contains_phrase(norm_msg, "para empresas")
            or contains_phrase(norm_msg, "nuestra empresa")
            or contains_phrase(norm_msg, "mi empresa")
            or contains_phrase(norm_msg, "nuestro local")
        )
        unavailable = [a for a in u.attributes if a in self.kb.intents.unavailable_attributes]
        if unavailable and not (unavailable == ["contenido"] and corporate_query):
            if (
                unavailable == ["contenido"]
                and hits
                and hits[0].record.stable_id is not None
                and hits[0].record.status == "verified"
                and hits[0].score >= ANSWER_THRESHOLD
            ):
                # «¿Qué contenidos tiene el curso X?»: el fragmento publicado del temario, si existe.
                line, published = self._attribute_line(hits[0].record, "contenido", u)
                if published:
                    return self._reply(answer=line, intent=CATEGORY_INTENTS[hits[0].record.category],
                        match_level=_retrieval_level(hits[0].score), sources=[self._source(hits[0].record)])
                return self._answer_from_hits(hits, terms)
            reply = self._unavailable_attribute(unavailable, u, hits, current, corrected)
            if reply is not None:
                return reply

        # 5. Recomendación o búsqueda.
        information = self._institutional_information(hits, plan.goal if plan else "unknown")
        if information is not None and not u.attributes and not (plan and (plan.enrollment or plan.browse or plan.ambiguous)):
            return information
        if (u.attributes and set(u.attributes) != {"audiencia"} and hits
            and hits[0].record.stable_id is not None and hits[0].record.status == "verified"
            and hits[0].score >= ANSWER_THRESHOLD and not (plan and plan.browse)
            and (len(hits) == 1 or hits[1].record.stable_id is None or hits[0].score - hits[1].score >= AMBIGUITY_MARGIN)):
            if (
                plan is not None
                and plan.recommend
                and plan.goal == "learn"
                and "modalidad" in u.attributes
                and current.modality != "cualquiera"
                and current.modality not in {"virtual" if m == "online" else m for m in hits[0].record.modalities}
                and (smart_alt := self._smart_catalog_recommend(message, corrected, profile, open_query=False)) is not None
            ):
                return smart_alt
            return self._followup([hits[0].record], u)
        general_cert_query = (
            "certificado" in u.attributes
            and (
                bool(hits and hits[0].record.status == "verified" and hits[0].record.source.kind != "catalogo_laravel"
                     and hits[0].score >= NEAR_SURE_MIN)
                or bool(re.search(
                    r"\b(?:envi\w*|provinci\w*|recog\w*|firma\w*|decano|constancia\w*|sin llevar|"
                    r"cuanto cobran|horas|en cuanto tiempo|al terminar|al acabar|postular|estado|concurso\w*)\b",
                    norm_msg,
                ))
            )
        )
        if (
            u.attributes
            and set(u.attributes) != {"audiencia"}
            and not corporate_query
            and not general_cert_query
            and self.kb.catalog is not None
            and not self.kb.catalog.catalog.is_expired(datetime.now(UTC))
            and not (current.specific_topics(self.generic) - {"modalidades", "horario", "fechas", "certificacion", "precios"})
            and not (hits and hits[0].record.stable_id is not None and hits[0].score >= ANSWER_THRESHOLD)
            # «Perdí mi certificado del curso…», «¿puedo cambiarme a otra fecha o me devuelven?»: una pregunta
            # frecuente o una política que coincide por frase clave manda sobre «el certificado/la fecha de cada curso».
            and not (hits and hits[0].record.status == "verified" and hits[0].record.category in {"faq", "politica"}
                     and hits[0].phrase_hit and hits[0].score >= NEAR_SURE_MIN)
            and (
                bool(current.topics & {"cursos", "capacitacion", "formacion"})
                or any(w in norm_msg.split() for w in ("curso", "cursos", "capacitacion", "capacitaciones"))
            )
        ):
            courses = [
                r for r in self.kb.records
                if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
            ][:5]
            if courses and any(self._attribute_line(c, a, u)[1] for c in courses for a in u.attributes):
                return self._followup(courses, u)
        if plan is not None:
            course_hit = bool(hits and hits[0].record.source.kind == "catalogo_laravel"
                              and hits[0].record.status == "verified" and hits[0].score >= ANSWER_THRESHOLD)
            steps = self.kb.get("proceso_matricula_pasos")
            if (plan.enrollment and not course_hit and steps is not None and steps.status == "verified"
                    and normalize(message) == normalize(glue.ENROLLMENT_QUERY)):
                # «¿Cómo puedo matricularme?» sin curso (botón del widget): los pasos verificados, no solo «escribe al
                # WhatsApp». Con catálogo cargado el plan de matrícula ganaba a la ficha (producción, 25/11/2026).
                return self._reply(answer=steps.answer, intent=CATEGORY_INTENTS[steps.category], match_level="alta",
                                   sources=[self._source(steps)])
            if plan.enrollment and steps is not None and steps.status == "verified":
                # «Quiero inscribirme en el curso de Comunicación» (prueba del propietario, 26/11/2026): los pasos
                # verificados, que ya incluyen el WhatsApp oficial (la web muestra el botón), en vez de solo el enlace.
                # El curso nombrado se cita para que quede en foco («¿y qué horario tiene?»).
                named = hits[0].record if course_hit else self._course_by_title(corrected, set())
                cited = [self._source(named)] if named is not None else []
                return self._reply(answer=steps.answer, intent="enrollment_request", match_level="alta",
                                   sources=[*cited, self._source(steps)])
            if plan.enrollment:
                contact = self.kb.get(self.kb.intents.human_handoff.record_id)
                sources = [self._source(contact)] if contact else []
                prefix = ""
                if (
                    hits
                    and hits[0].record.source.kind == "catalogo_laravel"
                    and hits[0].record.status == "verified"
                    and hits[0].score >= ANSWER_THRESHOLD
                ):
                    rec = hits[0].record
                    sources.insert(0, self._source(rec))
                    detalles = []
                    if rec.modalities:
                        detalles.append("modalidad " + ", ".join(MODALITY_LABEL[m] for m in rec.modalities))
                    if rec.schedule:
                        detalles.append(f"horario {rec.schedule}")
                    extra = f" ({'; '.join(detalles)})" if detalles else ""
                    prefix = f"Para el curso «{rec.title}»{extra}: "
                return self._reply(
                    answer=(f"{prefix}Para consultar la matrícula, continúa por el WhatsApp oficial de Horus Group: "
                            f"{self.contact.enrollment_url}. No compartas datos personales en este chat."),
                    intent="enrollment_request", match_level="alta",
                    sources=sources,
                )
            if plan.ambiguous:
                return self._clarify_goal()
            if plan.browse:
                if plan.goal == "learn" and self.kb.catalog is not None and not self.kb.catalog.catalog.is_expired(datetime.now(UTC)):
                    catalog_reply = self._browse_courses_reply(current.modality, recommend=False)
                    if catalog_reply is not None:
                        return catalog_reply
                if plan.goal != "learn":
                    return self._out_of_scope()
                listing = self.kb.get("cat_listado_formacion")
                expired = self.kb.catalog.catalog.is_expired(datetime.now(UTC))
                if listing is not None and not expired:
                    return self._reply(answer=listing.answer, intent="training_info",
                        match_level="alta", sources=[self._source(listing)])
                if expired:
                    # Los cursos existen pero su ficha no está revalidada: no decir que no hay ninguno.
                    return self._reply(answer=self._catalog_refreshing(), intent="unavailable_info",
                        match_level="ninguna", abstained=True)
                return self._reply(answer="Por ahora no hay cursos vigentes.",
                    intent="unavailable_info", match_level="ninguna", abstained=True)
            if plan.recommend:
                if not plan.subject:
                    if plan.goal == "learn" and self.kb.catalog is not None and not self.kb.catalog.catalog.is_expired(datetime.now(UTC)):
                        smart_open = self._smart_catalog_recommend(message, corrected, profile, open_query=True)
                        if smart_open is not None:
                            return smart_open
                        catalog_reply = self._browse_courses_reply(current.modality, recommend=True)
                        if catalog_reply is not None:
                            return catalog_reply
                    return self._clarify_goal()
                if (
                    plan.goal == "learn"
                    and profile.has_catalog_preferences()
                    and not self._names_unpublished_course(corrected)
                    and self.kb.catalog is not None
                    and not self.kb.catalog.catalog.is_expired(datetime.now(UTC))
                    and (smart_pref := self._smart_catalog_recommend(message, corrected, profile, open_query=True)) is not None
                ):
                    return smart_pref
                if unpublished:
                    return self._unpublished_topic(plan.goal, corrected)
                current.goal = plan.goal
                # En modo híbrido no se codifica el mensaje una segunda vez (latencia); el modelo ya cubre paráfrasis.
                whole = hits if not planned_search else (self.retrieve(message) if self.mode != "hybrid" else [])
                # Solo fichas informativas: una de formación («aprender», «estudiar») no gana a los cursos publicados
                # («quiero aprender redes desde cero» sigue recomendando el curso de redes).
                if self._clear_institutional(whole) and not whole[0].record.recommendable:
                    # «¿Tienen página de Facebook o Instagram donde publiquen sus cursos?»: la ficha de redes, no una
                    # recomendación de cursos ni «¿Tu consulta es sobre «Redes sociales»?».
                    return self._answer_from_hits(whole, terms)
                relevant = hits if planned_search else self.retrieve(topic or plan.subject)
                if (plan.goal == "learn" and any(h.record.general_information and h.score >= ANSWER_THRESHOLD for h in relevant)
                    and not any(h.record.source.kind == "catalogo_laravel" and h.record.kind == "course"
                        and h.record.status == "verified" and h.score >= ANSWER_THRESHOLD for h in relevant)):
                    return self._unpublished_topic("learn", corrected)
                course_hits = [
                    h for h in relevant
                    if h.record.source.kind == "catalogo_laravel" and h.record.status == "verified"
                    and h.record.kind == "course" and h.score >= ANSWER_THRESHOLD
                ]
                ambiguous_courses = (
                    len(course_hits) >= 2
                    and course_hits[0].score - course_hits[1].score < AMBIGUITY_MARGIN
                    and not profile.has_catalog_preferences()
                )
                return (
                    self._multi_recommend(corrected)
                    or self._catalog_recommend(relevant, current, by_title=plan.goal == "learn" and not u.attributes)
                    or (
                        self._smart_catalog_recommend(message, corrected, profile, open_query=False)
                        if plan.goal == "learn" and not ambiguous_courses
                        else None
                    )
                    or self._institutional_recommend(profile)
                    or self._clarify(relevant)
                )

        cue = has_recommendation_cue(corrected, self.kb)
        follow_up = (
            not cue and continued and has_profile_slot(corrected, self.kb) and len(tokenize(message)) <= 14
        )
        if cue or follow_up:
            if self.kb.catalog is not None:
                if hits and hits[0].record.id == "cat_listado_formacion":
                    return self._answer_from_hits(hits, terms)
                # «Estoy haciendo mi tesis y necesito asesoría, ¿me pueden ayudar?», «me gustaría conocer sus valores…»:
                # «necesito», «me gustaría» o «ayudar» suenan a pedir una recomendación, pero una ficha institucional
                # que coincide por frase clave y gana con holgura es la respuesta (fase 3, 26/11/2026).
                if self._clear_institutional(hits):
                    return self._answer_from_hits(hits, terms)
                return (
                    self._multi_recommend(corrected)
                    or self._catalog_recommend(hits, current, by_title=True)
                    or self._institutional_recommend(profile)
                    or self._institutional_fallback(hits, terms)
                )
            top = hits[0] if hits else None
            wants_topic = bool(self.recommender.wanted_topics(profile))
            # «¿Dan comprobante a nombre de mi empresa?»: «mi empresa» no convierte una pregunta frecuente
            # inequívoca (frase exacta y margen claro) en un pedido de recomendación.
            clear_faq = (top is not None and top.phrase_hit and top.record.status == "verified"
                and not top.record.recommendable and top.score >= NEAR_SURE_MIN and not wants_topic
                and (len(hits) == 1 or top.score - hits[1].score >= CLEAR_MARGIN)
                and bool(terms) and len(set(top.matched) & terms) >= len(terms) / 2)
            if clear_faq:
                return self._answer_from_hits(hits, terms)
            if top is not None and top.score >= ANSWER_THRESHOLD:
                if top.record.status != "verified" and top.phrase_hit:
                    return self._abstain_with_context(top, hits)
                if top.record.status == "verified" and not top.record.recommendable and not wants_topic:
                    return self._answer_from_hits(hits, terms)
            return self.recommender.recommend(profile, self.mode)

        if u.attributes:
            evidenced = self._evidenced_hit(hits, u)
            if evidenced is not None:
                return evidenced
        reply = self._answer_from_hits(hits, terms)
        if reply.intent == "out_of_scope" and current.goal == "learn" and not focus:
            # «Nunca he estudiado nada técnico, ¿por dónde empiezo?»: quiere aprender; priorizar catálogo si coincide.
            if self.kb.catalog is not None:
                cat = self._catalog_recommend(hits, current, by_title=True)
                if cat is not None:
                    return cat
            return self.recommender.recommend(profile, self.mode)
        if focus and u.referential and (reply.needs_clarification or reply.intent == "out_of_scope"):
            if names_other:  # «¿y entregan certificado?» tras los convenios: responde el registro nombrado
                named = hits[0].record
                return self._reply(answer=named.answer, intent=CATEGORY_INTENTS[named.category],
                    match_level="media", sources=[self._source(named)])
            return self._focus_reference(focus)  # "¿y eso qué incluye?"
        return reply

    def _stay_on_topic(self, reply: AdvisorReply, message: str, previous: list[KnowledgeRecord]) -> AdvisorReply:
        """Seguimiento dentro de un tema institucional que iba a pedir aclaración («perdí el mío» tras los certificados,
        «¿dónde presento la solicitud?» tras la devolución): se responde la opción ligada al tema en curso o, si el
        seguimiento es corto, el propio tema. Los cursos del catálogo siguen su flujo de seguimiento propio."""
        topics = [r for r in previous if r.stable_id is None and r.status == "verified" and r.id != "cat_listado_formacion"]
        if not reply.needs_clarification or not topics:
            return reply
        options = [r for i in (reply.context.focus_ids if reply.context else []) if (r := self.kb.get(i)) is not None]
        linked = [r for r in options if r.stable_id is None and r.status == "verified"
                  and any(r.id == f.id or r.id in f.related or f.id in r.related for f in topics)]
        if len(linked) == 1:
            return self._reply(answer=linked[0].answer, intent=CATEGORY_INTENTS[linked[0].category],
                               match_level="media", sources=[self._source(linked[0])])
        if len(previous) == 1 and len(set(content_tokens(message))) <= 5:
            topic = topics[0]  # el texto exacto de la ficha (Laravel no acepta el prefijo «Sobre «…»:» en fichas institucionales)
            return self._reply(answer=topic.answer, intent=CATEGORY_INTENTS[topic.category], match_level="media",
                               sources=[self._source(topic)])
        return reply

    def _dominant(self, hits: list[Hit]) -> bool:
        """La primera ficha gana con holgura aunque el relleno de una oración larga baje su puntaje (fase 3, 26/11/2026).

        Exige coincidencia por frase clave o al menos tres términos, que nadie más llegue al umbral de aclaración (o
        quede lejos) y que no sea una palabra suelta compartida: dos términos, o uno que solo tiene esa ficha
        («cookies» sí; «celular», que también está en medios de pago, no: «¿venden celulares de segunda?»).
        """
        if not hits:
            return False
        top, second = hits[0], (hits[1] if len(hits) > 1 else None)
        matched = set(top.matched)
        return ((top.phrase_hit or len(matched) >= 3) and top.score >= NEAR_SURE_MIN
                and (second is None or second.score < CLARIFY_THRESHOLD or top.score - second.score >= CLEAR_MARGIN)
                and (len(matched) >= 2 or any(self.lexical.distinctive(t) for t in matched)))

    def _clear_institutional(self, hits: list[Hit]) -> bool:
        """Ficha institucional verificada (no un curso del catálogo) que gana con holgura."""
        return (self._dominant(hits) and hits[0].record.status == "verified"
                and hits[0].record.source.kind != "catalogo_laravel")

    def _institutional_information(self, hits: list[Hit], goal: str) -> AdvisorReply | None:
        """Explicación pública sin anunciar ofertas, disponibilidad ni recomendaciones retiradas."""
        if goal == "learn" or self.kb.catalog is None:
            return None
        if any(h.record.source.kind == "catalogo_laravel" and h.record.status == "verified"
            and h.score >= ANSWER_THRESHOLD for h in hits):
            return None
        candidates = [h for h in hits if h.record.general_information and h.record.kind == "info"
            and h.record.status == "verified" and h.score >= ANSWER_THRESHOLD]
        if not candidates:
            return None
        first = candidates[0]
        if len(candidates) > 1 and first.score - candidates[1].score < AMBIGUITY_MARGIN:
            return None
        return self._reply(answer=first.record.answer, intent="service_info", match_level=_retrieval_level(first.score),
            sources=[self._source(first.record)])

    def recommend(self, request: RecommendRequest) -> AdvisorReply:
        text = " ".join([*request.interests, request.goal or ""]).strip()
        early = self._safety(text) if text else None
        if early is not None:
            return early
        profile = extract_profile(self.corrected(text), self.kb) if text else Profile()
        if request.level != "desconocido":
            profile.level = request.level
        if request.modality != "cualquiera":
            profile.modality = request.modality
        if request.audience != "desconocido":
            profile.audience = request.audience
        if profile.goal == "unknown" and profile.audience == "empresa":
            profile.goal = "service"
        if self.kb.catalog is not None:
            plan = plan_query(self.corrected(text))
            if plan.ambiguous:
                return self._clarify_goal()
            if plan.goal != "unknown":
                profile.goal = plan.goal
            return self._catalog_recommend(self.retrieve(plan.subject or text), profile) or self._clarify([])
        return self.recommender.recommend(profile, self.mode)

    def _published_terms(self, subject: str, text: str | None = None) -> str:
        """Palabras del tema que algún contenido indexado usa, en el orden del texto original.

        Las palabras funcionales entre dos palabras conservadas se mantienen para que una frase clave
        publicada («hojas de cálculo») siga reconociéndose; el resto del relleno se descarta.
        """
        wanted = set(subject.split())
        tokens = tokenize(text) if text is not None else subject.split()
        known = [t in wanted and bool(content_tokens(t)) and self.lexical.knows(content_tokens(t)[0]) for t in tokens]
        kept: list[str] = []
        for i, token in enumerate(tokens):
            if known[i]:
                kept.append(token)
            elif not content_tokens(token) and kept and kept[-1] == tokens[i - 1] and any(
                known[j] for j in range(i + 1, min(i + 3, len(tokens)))
            ):
                kept.append(token)  # «de» en «hojas de cálculo»
        return " ".join(kept)

    def _unpublished_topic(self, goal: str, text: str) -> AdvisorReply:
        """Tema sin ningún contenido publicado: se reconoce sin inventar y propone alternativas vigentes."""
        if goal == "service":
            return self._out_of_scope()
        kind = {"learn": "un curso o capacitación"}.get(goal, "información")
        listing = "¿Qué cursos ofrecen?"
        openings = (
            f"No encontré {kind} sobre ese tema.",
            f"Por ahora no tengo {kind} sobre ese tema.",
        )
        opening = openings[sum(map(ord, text)) % len(openings)]  # determinista: misma consulta, misma respuesta
        courses = [r for r in self._published_courses() if r.kind == "course"][:3] if goal == "learn" else []
        if courses:
            return self._reply(
                answer=(
                    f"{opening} Pregúntame «{listing}» o revisa las alternativas vigentes que tenemos disponibles; "
                    "también puedes consultar por formación personalizada con un asesor."
                ),
                intent="unavailable_info",
                match_level="ninguna",
                abstained=True,
                sources=[self._source(r) for r in courses],
                recommendations=[
                    self._recommendation(
                        Hit(record=r, score=0.7),
                        reason="Alternativa vigente disponible en Horus Group.",
                        signals=["alternativa vigente"],
                    )
                    for r in courses
                ],
            )
        return self._reply(
            answer=(f"{opening} Pregúntame «{listing}» y te cuento qué hay. "
                    "También puedes consultarlo con un asesor."),
            intent="unavailable_info",
            match_level="ninguna",
            abstained=True,
        )

    def _multi_recommend(self, text: str) -> AdvisorReply | None:
        """Consulta con varios temas («Excel y también cableado»): una opción publicada por tema, sin mezclar fuentes."""
        parts = re.split(r"\b(?:y|e|tambien|ademas|asi como|junto con)\b|[,;]", normalize(text))
        segments = [s for s in parts if content_tokens(s)]
        if len(segments) < 2:
            return None
        chosen: list[Hit] = []
        undecided: list[list[Hit]] = []
        for segment in segments[:3]:
            plan = plan_query(segment)
            terms = self._published_terms(plan.subject, segment)
            if not content_tokens(terms):
                continue
            options = [
                h for h in self.retrieve(terms)
                if h.record.source.kind == "catalogo_laravel" and h.record.status == "verified"
                and h.record.kind in {"course", "service"} and h.score >= ANSWER_THRESHOLD
                and not (plan.goal == "learn" and h.record.kind != "course")
                and not (plan.goal == "service" and h.record.kind != "service")
            ]
            if not options:
                continue
            if (len(options) > 1 and options[0].score - options[1].score < AMBIGUITY_MARGIN
                    and not set(content_tokens(options[0].record.title)) <= set(content_tokens(terms))):
                undecided.append([h for h in options if options[0].score - h.score < AMBIGUITY_MARGIN])
            elif all(c.record.id != options[0].record.id for c in chosen):
                chosen.append(options[0])
        ids = {c.record.id for c in chosen}
        # Una parte ambigua que ya cubre otra parte («limpieza de datos y gráficos») no es un tema distinto.
        pending = [opts for opts in undecided if not ids & {h.record.id for h in opts}]
        if pending and chosen:
            return self._clarify(pending[0])  # dos opciones parecidas para un tema: se pregunta, no se elige al azar
        if len(chosen) < 2:
            return None
        first = chosen[0]
        titles = [f"«{h.record.title}»" for h in chosen[1:]]
        others = titles[0] if len(titles) == 1 else f"{', '.join(titles[:-1])} y {titles[-1]}"
        return self._reply(
            answer=first.fragment.answer if first.fragment else first.record.answer,
            intent="course_recommendation" if first.record.kind == "course" else "service_recommendation",
            match_level=_retrieval_level(min(h.score for h in chosen)),
            sources=[self._source(h.record) for h in chosen],
            recommendations=[self._recommendation(h) for h in chosen],
            needs_clarification=True,
            clarification_question=f"Para tu otra consulta también tengo {others}. ¿Sobre cuál quieres más detalles?",
        )

    def _recommendation(
        self,
        hit: Hit,
        *,
        reason: str | None = None,
        signals: list[str] | None = None,
    ) -> Recommendation:
        record = hit.record
        doc = self.kb.documents_by_source.get(record.id)
        evidence = hit.fragment.text if hit.fragment else (doc.description if doc is not None else record.description)
        action = "cotización" if record.kind == "service" else "matrícula"
        url = self.contact.quote_url if record.kind == "service" else self.contact.enrollment_url
        return Recommendation(
            id=record.id,
            title=record.title,
            kind=record.kind,
            reason=reason or f"Lo que dice el contenido sobre tu consulta: «{evidence}».",
            evidence=[record.id],
            evidence_text=evidence,
            signals=signals or [],
            next_step=f"Para consultar la {action}, continúa por el WhatsApp oficial: {url}.",
            match_level=_retrieval_level(hit.score),
            url_path=record.source.url_path,
        )

    def _smart_catalog_recommend(
        self,
        message: str,
        corrected: str,
        profile: Profile,
        *,
        open_query: bool,
    ) -> AdvisorReply | None:
        """Recomendador automático multicriterio sobre cursos vigentes (temario, modalidad, duración, horario, inicio)."""
        courses = [r for r in self._published_courses() if r.kind == "course"]
        if not courses:
            return None
        effective_modality = profile.modality
        if effective_modality == "cualquiera" and glue.implies_virtual_city(corrected):
            effective_modality = "virtual"
        effective_profile = replace(profile, modality=effective_modality)

        # 1. Curso nombrado explícitamente pero en modalidad incompatible («Comunicación virtual» cuando es presencial)
        named = self._course_by_title(corrected, set())
        if named is not None and effective_modality != "cualquiera":
            named_mods = {"virtual" if m == "online" else m for m in named.modalities}
            if named_mods and effective_modality not in named_mods:
                alternatives = [
                    c for c in courses
                    if c.id != named.id
                    and effective_modality in {"virtual" if m == "online" else m for m in c.modalities}
                ]
                published_label = ", ".join(MODALITY_LABEL[m] for m in named.modalities)
                if alternatives:
                    alt_lines = "; ".join(f"«{c.title}»" for c in alternatives[:3])
                    recs = [
                        self._recommendation(
                            Hit(record=c, score=0.9),
                            reason=f"Disponible en modalidad {MODALITY_LABEL[effective_modality]}.",
                            signals=[f"modalidad: {effective_modality}"],
                        )
                        for c in alternatives[:3]
                    ]
                    return self._reply(
                        answer=(
                            f"«{named.title}» se dicta en modalidad {published_label}, no {MODALITY_LABEL[effective_modality]}. "
                            f"Si buscas modalidad {MODALITY_LABEL[effective_modality]}, te recomiendo: {alt_lines}."
                        ),
                        intent="course_recommendation",
                        match_level="alta",
                        sources=[self._source(named), *[self._source(c) for c in alternatives[:3]]],
                        recommendations=recs,
                    )
                return self._reply(
                    answer=(
                        f"«{named.title}» se dicta en modalidad {published_label} y por ahora no tenemos "
                        f"cursos vigentes en modalidad {MODALITY_LABEL[effective_modality]}."
                    ),
                    intent="course_recommendation",
                    match_level="alta",
                    sources=[self._source(named)],
                )

        # Solo activar el ranking multicriterio cuando hay preferencias explícitas (duración, horario, urgencia, certificado)
        # o coincidencia por temario/descripción; consultas genéricas sin preferencias siguen su flujo normal.
        has_extra_pref = (
            effective_profile.time_preference != "cualquiera"
            or effective_profile.duration_preference != "cualquiera"
            or effective_profile.urgency
            or effective_profile.certificate_preference != "cualquiera"
        )
        if open_query and not has_extra_pref:
            return None

        ranked = rank_catalog_courses(effective_profile, courses, corrected, self._similarity)
        if not ranked:
            return None
        compatible = [item for item in ranked if item.compatible_modality and item.compatible_time]
        if not open_query and not has_extra_pref:
            # Sin preferencias extra, exigir coincidencia temática real y sin empate ambiguo entre dos cursos.
            compatible = [item for item in compatible if item.topic_overlap > 0]
            if not compatible:
                return None
            if len(compatible) >= 2 and compatible[0].score - compatible[1].score < AMBIGUITY_MARGIN:
                return None

        if not compatible:
            # No hay ningún curso compatible con la modalidad/franja solicitada: decirlo honestamente y proponer alternativas.
            top_alts = ranked[:3]
            recs = [
                self._recommendation(
                    Hit(record=item.record, score=max(0.55, item.score)),
                    reason=("; ".join(item.reasons) or "Opción vigente disponible").capitalize() + ".",
                    signals=list(item.signals),
                )
                for item in top_alts
            ]
            alt_names = ", ".join(f"«{item.record.title}»" for item in top_alts)
            return self._reply(
                answer=(
                    f"Por ahora no tenemos un curso que cumpla exactamente esa combinación de modalidad y horario. "
                    f"Las opciones vigentes disponibles son: {alt_names}."
                ),
                intent="course_recommendation",
                match_level="media",
                sources=[self._source(item.record) for item in top_alts],
                recommendations=recs,
            )

        selected = compatible[:3]
        top = selected[0]
        recs = [
            self._recommendation(
                Hit(record=item.record, score=max(0.65, item.score)),
                reason=("; ".join(item.reasons) or "Opción vigente relacionada con tu búsqueda").capitalize() + ".",
                signals=list(item.signals),
            )
            for item in selected
        ]
        if len(selected) == 1 or top.score - selected[1].score >= 0.12:
            why = "; ".join(top.reasons) if top.reasons else "se ajusta a lo que buscas"
            return self._reply(
                answer=f"Te recomiendo «{top.record.title}»: {why}. {top.record.answer}",
                intent="course_recommendation",
                match_level="alta" if top.score >= 0.65 else "media",
                sources=[self._source(top.record)],
                recommendations=[recs[0]],
            )
        lines = ["Estas opciones vigentes se ajustan a lo que buscas:"]
        for idx, item in enumerate(selected, 1):
            why = "; ".join(item.reasons) if item.reasons else "opción vigente"
            lines.append(f"{idx}. {item.record.title}: {why}.")
        return self._reply(
            answer="\n".join(lines),
            intent="course_recommendation",
            match_level="alta" if top.score >= 0.65 else "media",
            sources=[self._source(item.record) for item in selected],
            recommendations=recs,
        )

    def _browse_courses_reply(self, modality: str, recommend: bool) -> AdvisorReply | None:
        courses = [
            r for r in self.kb.records
            if r.source.kind == "catalogo_laravel" and r.status == "verified" and r.kind in {"course", "training_program"}
        ]
        if not courses:
            return None
        if modality != "cualquiera":
            matches = [
                r for r in courses
                if modality in {"virtual" if m == "online" else m for m in r.modalities}
            ]
            if len(matches) == 1 and recommend and matches[0].kind == "course":
                rec = matches[0]
                return self._reply(
                    answer=rec.answer,
                    intent="course_recommendation",
                    match_level="alta",
                    sources=[self._source(rec)],
                    recommendations=[self._recommendation(Hit(record=rec, score=1.0))],
                )
            if matches:
                titles = ", ".join(r.title for r in matches[:8])
                recs = (
                    [self._recommendation(Hit(record=r, score=0.9)) for r in matches[:3] if r.kind == "course"]
                    if recommend
                    else []
                )
                return self._reply(
                    answer=(f"En modalidad {MODALITY_LABEL[modality]} están vigentes: {titles}. "
                            "Dime cuál te interesa y te cuento su horario y detalles."),
                    intent="training_info",
                    match_level="alta",
                    sources=[self._source(r) for r in matches[:5]],
                    recommendations=recs,
                )
            other = ", ".join(
                f"{r.title} ({', '.join(MODALITY_LABEL[m] for m in r.modalities)})" if r.modalities else r.title
                for r in courses[:6]
            )
            return self._reply(
                answer=f"Por ahora no hay cursos en modalidad {MODALITY_LABEL[modality]}. Sí tenemos: {other}.",
                intent="training_info",
                match_level="media",
                sources=[self._source(r) for r in courses[:5]],
            )
        if recommend and len(courses) == 1 and courses[0].kind == "course":
            rec = courses[0]
            return self._reply(
                answer=rec.answer,
                intent="course_recommendation",
                match_level="alta",
                sources=[self._source(rec)],
                recommendations=[self._recommendation(Hit(record=rec, score=1.0))],
            )
        listing = self.kb.get("cat_listado_formacion")
        if listing is None:
            return None
        return self._reply(
            answer=listing.answer,
            intent="training_info",
            match_level="alta",
            sources=[self._source(listing)],
        )

    def _clarify_goal(self) -> AdvisorReply:
        return self._reply(answer="Puedo ayudarte con información de cursos, capacitaciones y atención al cliente de Horus Group.",
            intent="clarification", match_level="baja", needs_clarification=True,
            clarification_question="¿Buscas un curso o capacitación? ¿Sobre qué tema?")

    def _out_of_scope(self) -> AdvisorReply:
        """Servicios no educativos: el asistente solo atiende educación y atención al cliente de Horus Group."""
        return self._reply(
            answer=(f"{OUT_OF_SCOPE_OPENING} atiende temas de educación (cursos, capacitaciones, asesoramiento, "
                    "convenios, pagos y atención al cliente de Horus Group); no ofrecemos esos servicios. "
                    f"Para consultas educativas, escríbenos al {self.contact.phone} o a {self.contact.email}."),
            intent="unavailable_info", match_level="ninguna", abstained=True)

    def _catalog_refreshing(self) -> str:
        """Catálogo caducado: las fichas existen pero no están revalidadas; se deriva sin negar que haya cursos."""
        return ("La lista de cursos se está actualizando en este momento, así que no puedo confirmarte cuáles están abiertos. "
                f"Un asesor puede indicarte la oferta actual al {self.contact.phone} o en {self.contact.email}.")

    def _goal_course(self, message: str, corrected: str, courses: list[KnowledgeRecord]) -> AdvisorReply | None:
        """«Me cuesta hablar en público», «quiero ser técnico de redes»: el único curso publicado que trata esa meta.

        Los temas salen de un léxico cerrado (glue.goal_subjects) y se buscan en el título y la descripción de los
        cursos vigentes; con cero o varios cursos posibles se sigue el flujo general. Responde con el texto exacto de la
        ficha, como el resto de recomendaciones.
        """
        subjects = glue.goal_subjects(message) | glue.goal_subjects(corrected)
        if not subjects:
            return None
        # «Quiero inscribirme en Comunicación» pide los pasos de matrícula; «capacitar a nuestro personal» es una
        # capacitación para empresas: ninguna de las dos es una recomendación.
        if re.search(r"\b(?:inscrib\w*|matricul\w*)\b", normalize(corrected)):
            return None
        office_worker = re.search(r"\btrabajo en (?:una |la )?oficina\b", normalize(corrected))
        if (extract_profile(corrected, self.kb).audience == "empresa" and not office_worker) or re.search(
                r"\b(?:nuestro personal|nuestros trabajadores|nuestros colaboradores|mi personal|empresa)\b",
                normalize(corrected)):
            return None
        matched = []
        for rec in courses:
            own = set(content_tokens(" ".join([rec.title, rec.description, *rec.keywords])))
            # Los términos pasan por la misma raíz que el curso («redes» → «red»).
            if rec.kind == "course" and any(own & set(content_tokens(" ".join(glue.goal_subject_terms(s))))
                                            for s in subjects):
                matched.append(rec)
        if len(matched) != 1:
            return None
        rec = matched[0]
        # «Quiero información del curso de Ofimática» nombra el curso: lo responde el flujo del curso nombrado.
        # «me interesa python y excel»: otro curso publicado también coincide, así que se pregunta en el flujo general.
        # «Básico» no distingue un curso de otro («algo básico de conectividad»).
        specific = re.sub(r"\bbasic[oa]s?\b", "", normalize(corrected))
        if glue.named_course_subjects(corrected) or any(r.id != rec.id for r in self._course_by_content(specific)):
            return None
        asks_info = re.search(r"\b(?:informacion|info|detalles?|datos|de que trata|cuentame|hablame)\b",
                              normalize(corrected))
        if asks_info and self._course_by_title(corrected, set()) is not None:
            return None  # «Quiero información del curso Comunicacion»
        modality = extract_profile(corrected, self.kb).modality
        if modality != "cualquiera" and modality not in {"virtual" if m == "online" else m for m in rec.modalities}:
            return None
        return self._reply(
            answer=rec.answer,
            intent="course_recommendation",
            match_level="media",
            sources=[self._source(rec)],
            recommendations=[self._recommendation(Hit(record=rec, score=0.9))],
        )

    def _course_by_content(self, message: str) -> list[KnowledgeRecord]:
        """Cursos publicados cuyo título o descripción comparte términos propios con la consulta (p. ej. Excel, Word)."""
        if self._names_unpublished_course(message):
            return []
        generic = {
            "curso", "cursos", "capacitacion", "capacitaciones", "taller", "programa", "clase", "clases", "aprender",
            "estudiar", "trabajo", "diario", "persona", "personas", "otras", "otro", "desde", "cero", "mejorar",
            "conocer", "conoce", "usar", "uso", "mucho", "necesito", "busco", "quiero", "recomiendan", "recomiendas",
            "informacion", "centra", "intercambiar", "mision", "vision", "valores", "empresa", "empresas",
            "institucion", "principiante", "principiantes", "basico", "basica", "habilidades",
        }
        asked = {t for t in content_tokens(message) if t not in generic and t not in TITLE_COMMON_WORDS and len(t) >= 4}
        if not asked:
            return []
        matched: list[tuple[int, KnowledgeRecord]] = []
        for rec in self._published_courses():
            own = {t for t in content_tokens(f"{rec.title} {rec.description}")
                   if t not in generic and t not in TITLE_COMMON_WORDS and len(t) >= 4}
            overlap = len(asked & own)
            if overlap >= 1:
                matched.append((overlap, rec))
        matched.sort(key=lambda pair: (-pair[0], pair[1].id))
        if not matched:
            return []
        best = matched[0][0]
        return [rec for count, rec in matched if count == best][:3]

    def _institutional_recommend(self, profile: Profile) -> AdvisorReply | None:
        """Con catálogo cargado, no perder recomendaciones institucionales verificadas (tesis, empresas, convenios)."""
        wanted = self.recommender.wanted_topics(profile)
        if not wanted:
            return None
        candidates = [
            r for r in self.kb.records
            if r.source.kind != "catalogo_laravel"
            and r.status == "verified"
            and r.recommendable
            and r.kind in {"advisory", "training_program", "agreement"}
        ]
        if not candidates:
            return None
        sims = self._similarity(profile.text, {r.id for r in candidates})
        scored = [self.recommender._score(r, profile, sims.get(r.id, 0.0)) for r in candidates]
        ranked = [x for x in scored if x.covered and x.score >= 0.45]
        ranked.sort(key=lambda x: (-x.score, x.record.id))
        if not ranked:
            return None
        if len(ranked) == 1 or ranked[0].score - ranked[1].score >= AMBIGUITY_MARGIN:
            rec = ranked[0].record
            return self._reply(
                answer=rec.answer,
                intent=CATEGORY_INTENTS[rec.category],
                match_level="alta" if ranked[0].score >= 0.7 else "media",
                sources=[self._source(rec)],
            )
        return None

    def _catalog_recommend(self, hits: list[Hit], profile: Profile, by_title: bool = False) -> AdvisorReply | None:
        effective_modality = profile.modality
        if effective_modality == "cualquiera" and glue.implies_virtual_city(profile.text):
            effective_modality = "virtual"
        candidates = []
        for hit in hits:
            record = hit.record
            if record.source.kind != "catalogo_laravel" or record.status != "verified" or record.kind not in {"course", "service"} or hit.score < ANSWER_THRESHOLD:
                continue
            if profile.goal == "learn" and record.kind != "course" or profile.goal == "service" and record.kind != "service":
                continue
            if effective_modality != "cualquiera" and effective_modality not in {"virtual" if m == "online" else m for m in record.modalities}:
                continue
            candidates.append(hit)
        if (len(candidates) > 1 and candidates[0].score - candidates[1].score < AMBIGUITY_MARGIN
            and not set(content_tokens(candidates[0].record.title)) <= set(content_tokens(profile.text))):
            return None
        title_match = False
        if not candidates and by_title:
            # «Quiero aprender redes desde cero» o consulta larga que nombra Excel/Word/comunicación del catálogo.
            named = self._course_by_title(profile.text, set())
            if named is not None and named.kind == "course":
                hit_named = next((h for h in hits if h.record.id == named.id), Hit(record=named, score=0.65))
                candidates = [hit_named]
            else:
                by_content = [r for r in self._course_by_content(profile.text) if r.kind == "course"]
                candidates = [next((h for h in hits if h.record.id == r.id), Hit(record=r, score=0.65)) for r in by_content]
            if candidates and effective_modality != "cualquiera":
                candidates = [
                    c for c in candidates
                    if effective_modality in {"virtual" if m == "online" else m for m in c.record.modalities}
                ]
            title_match = bool(candidates)
        if not candidates:
            if (effective_modality != "cualquiera"
                    and not profile.specific_topics(self.generic)
                    and not self._names_unpublished_course(profile.text)):
                return self._browse_courses_reply(effective_modality, recommend=True)
            return None
        hit = candidates[0]
        record = hit.record
        # Otras fichas publicadas que también cubren lo pedido (hasta dos), cada una con su motivo y enlace.
        others = [h for h in candidates[1:] if h.record.kind == record.kind]
        others = [h for i, h in enumerate(others) if all(o.record.id != h.record.id for o in others[:i])][:2]
        chosen = [hit, *others]
        question = None
        if others:
            titles = [f"«{h.record.title}»" for h in others]
            question = (f"También coincide{'n' if len(titles) > 1 else ''} con lo que buscas: {' y '.join(titles)}. "
                        "¿Quieres que te cuente de alguno?")
        return self._reply(answer=hit.fragment.answer if hit.fragment else record.answer,
            intent="course_recommendation" if record.kind == "course" else "service_recommendation",
            match_level="media" if title_match else _retrieval_level(hit.score), sources=[self._source(h.record) for h in chosen],
            recommendations=[self._recommendation(h) for h in chosen],
            needs_clarification=bool(others), clarification_question=question)
