"""Pegamento conversacional: mensajes cortos que solo tienen sentido dentro de una conversación.

«ok», «sí», «no, gracias», «el otro», «el primero», «más barato», «no entendí», «repite», «jaja»… Hoy caían en una
aclaración genérica o en «No tengo información confirmada». Este módulo solo CLASIFICA el mensaje (reglas
cerradas sobre el texto normalizado, sin librerías ni modelos) y ofrece frases de cortesía con variantes.

Lo que decide el motor con esta clasificación (chat_engine._glue):
  · sin contexto: una frase amable que reconduce, sin inventar nada;
  · con un curso en foco: se reutiliza el flujo de seguimiento ya verificado (detalles, precio, horario) o se elige
    la opción pedida; nunca se afirma un dato que la ficha publicada no tenga;
  · las frases de cortesía no llevan cifras, enlaces ni nombres: Laravel las acepta como cortesía sin fuentes.

Las variantes se eligen con un hash del mensaje normalizado: la misma entrada da siempre la misma respuesta
(pruebas estables) y entradas distintas no suenan a una plantilla única.
"""

from __future__ import annotations

import re
import unicodedata
import zlib
from typing import Literal

from app.core.text import normalize, tokenize

Kind = Literal[
    "ack", "yes", "no", "repeat", "confused", "laugh", "howareyou", "sorry", "empty", "help", "rude", "time", "english",
    "foreign",
]
Pick = Literal["other", "first", "second", "third", "fourth", "last"]
Comparative = Literal["price", "duration", "schedule"]

_MAX_TOKENS = 6

_ACK = frozenset({
    "ok", "okay", "okey", "vale", "listo", "perfecto", "entiendo", "entendido", "genial", "excelente", "buenisimo",
    "ya veo", "ya entendi", "esta bien", "muy bien", "de acuerdo", "super", "bacan", "chevere", "ok chevere", "ah ok",
    "ok ok", "suena bien", "suena interesante",
})
_ACK_WORDS = frozenset({
    "ok", "okay", "okey", "vale", "listo", "perfecto", "entiendo", "entendido", "genial", "excelente", "buenisimo", "super",
    "bacan", "chevere", "ya", "ah", "muy", "bien", "aja", "ajam", "ahh", "ahhh", "okis", "oki", "okas", "okidoki", "claro",
})
_YES = frozenset({
    "si", "sii", "claro", "dale", "por favor", "si por favor", "claro que si", "cuentame", "adelante", "quiero",
    "quiero saber mas", "si quiero", "si dale", "si claro", "seguro", "porfa", "si porfa", "cuentame mas", "dime",
    "dime mas", "dame mas", "mas informacion", "mas detalles", "continua", "sigue",
    # Confirmar la opción de una aclaración («¿Tu consulta es sobre…?»).
    "si eso", "eso", "si es eso", "eso mismo", "exacto", "asi es", "correcto", "si sobre eso", "si de eso",
})
_NO = frozenset({
    "no", "nop", "no gracias", "no gracias asi esta bien", "no asi esta bien", "asi esta bien", "nada mas",
    "eso es todo", "por ahora no", "no por ahora", "no por el momento", "eso seria todo", "ninguna", "ninguno",
    "no nada mas",
})
_REPEAT = frozenset({"repite", "repitelo", "repiteme", "repite porfa", "repiteme porfa", "repitelo porfa", "otra vez", "de nuevo", "puedes repetir", "repetir"})
_CONFUSED = frozenset({
    "explicame mejor", "explicalo mejor", "no entendi", "no comprendi", "no entiendo", "como asi",
    "no entendi explicame mejor", "no entiendo explicame mejor", "no entendi explica mejor",
    "que quieres decir", "no te entendi", "explica mejor", "puedes explicar mejor", "mas claro", "dilo de otra forma",
    "no entendi nada", "no comprendo", "no me quedo claro", "no me entiendes", "no me estas entendiendo",
})
_HOWAREYOU = frozenset({
    "como estas", "que tal", "q tal", "como te va", "como andas", "como te encuentras", "todo bien", "bien y tu", "muy bien y tu",
    "bien gracias y tu", "y tu", "y tu como estas", "como has estado", "que tal estas", "como vas",
})
# Piden ayuda sin decir todavía sobre qué: se invita a contar la consulta (sin adivinar un tema).
_HELP = frozenset({
    "que servicios tienen",
    "me puedes ayudar", "me pueden ayudar", "puedes ayudarme", "pueden ayudarme", "me ayudas", "me ayudan", "ayudame",
    "ayudenme", "ayuda", "ayuda por favor", "necesito ayuda", "necesito tu ayuda", "tengo una duda", "tengo una pregunta",
    "tengo una consulta", "una pregunta", "una consulta", "una duda", "quisiera hacer una consulta", "quiero hacer una consulta",
    "quiero hacer una pregunta", "puedo hacerte una pregunta", "te puedo hacer una pregunta", "consulta", "pregunta",
    "info", "informes", "mas info", "quiero info", "quiero informes", "una info", "menu", "ver menu", "opciones", "ver opciones",
    # Pedir «información» sin tema respondía con la ficha del primer curso que la mencionaba.
    "quiero informacion", "quisiera informacion", "necesito informacion", "deseo informacion",
    "dame informacion", "informacion porfa", "informacion por favor", "info porfa", "info por favor",
    "por favor info", "por favor informacion", "por favor ayudame", "ayudame por favor",
    "queria hacer una consulta", "queria hacer unas consultas", "quisiera hacer unas consultas", "quiero hacer unas consultas",
    "tengo unas consultas", "tengo unas preguntas", "tengo unas dudas", "unas consultas", "unas preguntas",
    "help", "que haces", "interesado", "interesada", "estoy interesado", "estoy interesada",
})
# «Hola, ¿qué tal? Quería hacer unas consultas»: el saludo delante no cambia que todavía no dijo sobre qué.
_GREETING_PREFIX = re.compile(r"^(?:hola|buenas|buenos dias|buenas tardes|buenas noches|buen dia)(?: (?:que tal|como estas))? ")
_TIME = frozenset({
    "que hora es", "que dia es", "que dia es hoy", "que fecha es", "que fecha es hoy", "en que fecha estamos",
    "que dia estamos", "sabes que hora es", "me dices la hora", "dime la hora",
})
# Groserías e insultos frecuentes (léxico cerrado; se responde con calma y se reconduce, sin repetir la palabra).
_RUDE_WORDS = frozenset({
    "idiota", "idiotas", "imbecil", "imbeciles", "estupido", "estupida", "tonto", "tonta", "inutil", "inutiles", "basura",
    "mierda", "carajo", "huevon", "cojudo", "cojuda", "pendejo", "pendeja", "maldito", "maldita", "porqueria", "csm", "ctm",
    "conchatumadre", "puta", "puto", "webon", "burro", "burra", "baboso", "babosa", "mediocre", "pesimo", "pesima",
    "malisimo", "malisima", "apestas", "chafa",
})
_RUDE_PHRASES = ("bot tan malo", "no sirves", "no sirves para nada", "eres malo", "eres mala", "que malo eres", "no entiendes nada",
                 # Frustración con el asistente: se responde con calma y se ofrece un asesor (no es un reclamo de servicio).
                 "me tienes harto", "me tienes harta", "deja de repetir", "repites lo mismo", "me canse de escribirte",
                 "no me ayudas", "nadie me ayuda", "respondeme bien")
# Inglés: palabras que no son español. Basta un saludo suelto o una frase mayoritariamente inglesa.
_ENGLISH_WORDS = frozenset({
    "hello", "hi", "hey", "what", "how", "do", "does", "you", "your", "the", "is", "are", "can", "i", "my", "offer",
    "courses", "course", "much", "it", "cost", "speak", "english", "please", "thanks", "thank", "where", "when", "which",
    "have", "any", "about", "want", "need", "help", "price", "good", "morning", "afternoon", "evening", "classes", "who",
    "information", "info", "location", "located", "schedule", "enroll", "certificate", "there", "this", "that", "tell", "me",
    "opening", "hours", "open", "talk", "human", "person", "to", "lot", "bye", "goodbye", "see", "later", "online", "study",
    "from", "abroad", "give", "certificates", "networking", "in", "thesis", "with", "pay", "ok", "office", "phone", "number",
    "time", "sorry", "a", "an", "of", "for", "live", "learn", "excel", "yes", "no", "we", "they", "am",
})
_ENGLISH_ONLY = frozenset({"hello", "hi", "thanks", "thank", "please", "english", "help", "what", "how", "where", "you", "your",
                           "does", "the", "offer", "speak", "much", "good", "morning", "afternoon", "evening", "who", "which",
                           "opening", "hours", "talk", "want", "bye", "goodbye", "see", "later", "give", "abroad", "study",
                           "networking", "thesis", "office", "phone"})
_SPANISH_HINTS = frozenset({"que", "como", "donde", "cuando", "cuanto", "curso", "cursos", "el", "la", "los", "las", "de", "y",
                            "quiero", "tienen", "hola", "por", "para", "un", "una", "es", "son"})
_SORRY = frozenset({"perdon", "disculpa", "disculpame", "disculpe", "lo siento", "perdona"})
_LAUGH = re.compile(r"^(?:j+[aeiou]+)+j*$|^(?:ha)+h?$|^(?:xd)+$|^lol$|^jaja\w*$|^jeje\w*$")

_PICKS: dict[str, Pick] = {
    "el otro": "other", "la otra": "other", "el otro curso": "other", "y el otro": "other", "y la otra": "other",
    "el primero": "first", "la primera": "first", "el primer curso": "first", "el de arriba": "first",
    "y el primero": "first", "y la primera": "first",
    "el segundo": "second", "la segunda": "second", "el segundo curso": "second", "el de abajo": "second",
    "y el segundo": "second", "y la segunda": "second",
    "el tercero": "third", "la tercera": "third", "el tercer curso": "third",
    "y el tercero": "third", "y la tercera": "third",
    "el cuarto": "fourth", "la cuarta": "fourth", "el cuarto curso": "fourth",
    "y el cuarto": "fourth", "y la cuarta": "fourth",
    "el ultimo": "last", "la ultima": "last", "el ultimo curso": "last",
    "y el ultimo": "last", "y la ultima": "last",
}
_COMPARATIVES: dict[str, Comparative] = {
    "mas barato": "price", "mas baratos": "price", "mas economico": "price", "mas economicos": "price",
    "algo mas barato": "price", "uno mas barato": "price", "el mas barato": "price", "el mas economico": "price",
    "mas corto": "duration", "mas cortos": "duration", "el mas corto": "duration", "mas rapido": "duration",
    "mas temprano": "schedule", "mas tarde": "schedule", "otro horario": "schedule",
}


def _clean(message: str) -> str:
    """Texto normalizado sin los signos de cortesía que no cambian el sentido («y», «pues», «entonces»)."""
    tokens = [t for t in tokenize(normalize(message)) if t not in {"pues", "entonces", "bueno", "mmm", "eh", "emm", "ahorita"}]
    return " ".join(tokens)


def _english(tokens: list[str]) -> bool:
    # «hola, what time do you open?»: un «hola» delante no vuelve española una frase en inglés.
    if not tokens or len(tokens) > 12 or set(tokens) & (_SPANISH_HINTS - {"hola"}):
        return False
    if len(tokens) == 1:
        return tokens[0] in {"hello", "hi", "thanks", "english", "bye", "goodbye"}
    english = sum(1 for t in tokens if t in _ENGLISH_WORDS)
    return english / len(tokens) >= 0.6 and bool(set(tokens) & _ENGLISH_ONLY)


# Otros idiomas (portugués, francés, italiano y quechua): palabras frecuentes que no son español. Lista cerrada.
_FOREIGN_WORDS = frozenset({
    "ola", "oi", "tudo", "bem", "bom", "boa", "dia", "obrigado", "obrigada", "muito", "voce", "voces", "quais", "qual", "custa",
    "onde", "fica", "escritorio", "aceitam", "pagamento", "pix", "quero", "estudar", "falar", "tchau", "oferecem", "cursos",
    "curso", "o", "a", "por", "quanto", "bonjour", "bonsoir", "merci", "beaucoup", "salut", "avez", "vous", "des", "cours",
    "au", "revoir", "je", "suis", "combien", "ciao", "grazie", "mille", "buongiorno", "buonasera", "prego", "arrivederci",
    "corsi", "rimaykullayki", "allillanchu", "allinllachu", "imaynalla", "imaynallam", "kachkanki", "sulpayki", "yusulpayki",
    "tupananchiskama", "tupananchikkama", "excel",
})
# Las que solo existen en esos idiomas: sin al menos una, «por curso» o «a dia» no se toman como otro idioma.
_FOREIGN_ONLY = frozenset({
    "oi", "tudo", "bom", "obrigado", "obrigada", "muito", "voce", "voces", "quais", "custa", "fica", "escritorio", "aceitam",
    "pagamento", "pix", "quero", "estudar", "falar", "tchau", "oferecem", "bonjour", "bonsoir", "merci", "beaucoup", "salut",
    "avez", "vous", "revoir", "je", "suis", "combien", "ciao", "grazie", "buongiorno", "buonasera", "prego", "arrivederci",
    "corsi", "rimaykullayki", "allillanchu", "allinllachu", "imaynalla", "imaynallam", "kachkanki", "sulpayki", "yusulpayki",
    "tupananchiskama", "tupananchikkama",
})


def _foreign(tokens: list[str]) -> bool:
    """Mensaje breve en portugués, francés, italiano o quechua: se avisa que el asistente responde en español."""
    if not tokens or len(tokens) > 12 or not set(tokens) & _FOREIGN_ONLY:
        return False
    return sum(1 for t in tokens if t in _FOREIGN_WORDS) / len(tokens) >= 0.6


# Mensajes hechos solo de cortesía, aunque traigan vocativos o fórmulas («buen día joven», «gracias de verdad»,
# «le agradezco», «hola, espero se encuentre bien», «me despido»): basta una marca y que el resto sea relleno de cortesía.
_GREET_MARKS = frozenset({"hola", "ola", "holi", "holis", "holaa", "buenas", "buenass", "buenos", "buen", "wenas", "saludos",
                          "hey", "alo"})
_THANKS_MARKS = frozenset({"gracias", "graciass", "gracia", "grax", "grasias", "agradezco", "agradecido", "agradecida",
                           "agradecemos", "agradece", "pague"})
_BYE_MARKS = frozenset({"adios", "adiosito", "chau", "chao", "chaito", "chaufa", "bye", "despido", "despedimos"})
_BYE_PHRASE = re.compile(r"\b(?:me (?:voy|retiro|despido)|nos vemos|hasta (?:luego|pronto|manana|la proxima|otro dia|la vista)"
                         r"|luego (?:hablamos|te escribo|les escribo)|cuidate|cuidese)\b")
_COURTESY_REST = frozenset((
    "aya de verdad por todo toda la el lo los mucho muchas muchisimas muchisimo mil muy te le les me se nos ya ok okey bueno "
    "listo perfecto excelente genial y joven senorita senor senora amigo amiga crack causa bro pata hermano estimado estimada "
    "estimados estimadas horus dios bendiciones bendiga info informacion ayuda respuesta responder rapido tan tu su parte "
    "espero encuentre encuentres bien que tenga tengas buen dia dias tarde tardes noche noches entendi entendido con todos "
    "usted ustedes disculpe disculpa hasta otro voy pronto luego manana proxima un una a sirvio servido amable atencion q tal "
    "como esta estas eso era seria es al vista hablamos escribo pasaste retiro despido cuidate cuidese siempre igualmente "
    "tambien saludo cordial cordiales vemos"
).split())


def courtesy_kind(message: str) -> Literal["greeting", "thanks", "farewell"] | None:
    """Saludo, agradecimiento o despedida aunque no coincida con una frase fija; None si trae una consulta."""
    normalized = normalize(message).replace("ñ", "n")  # «señorita», «mañana»
    tokens = tokenize(normalized)
    if not tokens or len(tokens) > 10:
        return None
    if tokens in (["habla"], ["habla", "causa"], ["habla", "pe"]):
        return "greeting"  # saludo peruano; solo como mensaje completo («habla inglés» es una pregunta)
    if normalized.strip(" .,!¡¿?") in {"que onda", "que onda bro"}:
        return "greeting"  # «q onda bro»
    marks = set(tokens) & (_GREET_MARKS | _THANKS_MARKS | _BYE_MARKS)
    bye_phrase = _BYE_PHRASE.search(normalized) is not None
    if not (marks or bye_phrase) or not set(tokens) <= _GREET_MARKS | _THANKS_MARKS | _BYE_MARKS | _COURTESY_REST:
        return None
    if bye_phrase or marks & _BYE_MARKS:
        return "farewell"
    return "thanks" if marks & _THANKS_MARKS else "greeting"


def is_rude(message: str) -> bool:
    """Insulto o grosería en un mensaje breve (hasta 10 palabras): se responde con calma y se reconduce."""
    clean = _clean(message)
    tokens = clean.split()
    if not tokens or len(tokens) > 10:
        return False
    return bool(set(tokens) & _RUDE_WORDS) or any(f" {p} " in f" {clean} " for p in _RUDE_PHRASES)


def classify(message: str) -> Kind | None:
    """Tipo de mensaje de pegamento, o None si es una consulta normal."""
    base = normalize(message)
    if not base.strip():
        return "empty"  # solo emojis o signos
    clean = _clean(message)
    if not clean:
        return "ack" if base.strip(" .,!¡") in {"mmm", "bueno", "pues", "entonces"} else None
    if is_rude(message):
        return "rude"
    if _english(clean.split()):
        return "english"
    if _foreign(clean.split()):
        return "foreign"
    if _GREETING_PREFIX.sub("", clean) in _HELP and len(clean.split()) <= _MAX_TOKENS + 3:
        return "help"
    if len(clean.split()) > _MAX_TOKENS:
        return None
    if clean in _HELP:
        return "help"
    if clean in _TIME:
        return "time"
    if clean in _REPEAT:
        return "repeat"
    if clean in _CONFUSED:
        return "confused"
    if clean in _ACK or (len(clean.split()) <= 4 and set(clean.split()) <= _ACK_WORDS):
        return "ack"  # también combinadas: «perfecto, entendido», «ok listo», «ya, genial»
    if clean in _YES:
        return "yes"
    if clean in _NO:
        return "no"
    if clean in _HOWAREYOU:
        return "howareyou"
    if clean in _SORRY:
        return "sorry"
    if _LAUGH.match(clean.replace(" ", "")):
        return "laugh"
    return None


_IDENTITY = re.compile(
    r"\b(eres|seras|es usted|usas|utilizas|funcionas con)\b.{0,25}\b(ia|inteligencia artificial|chatgpt|chat gpt|gpt|openai|"
    r"gemini|copilot|un modelo|modelo de lenguaje|robot|bot|chatbot|maquina|programa|real|una persona|humano|humana|"
    r"inteligente|asistente|de verdad)\b"
    r"|\bhablo con (?:una? )?(?:maquina|robot|bot|programa|persona|humano)\b"
    r"|\bque (?:tipo de )?(?:preguntas|temas|cosas)\b.{0,12}\b(?:respondes|manejas|sabes|contestas|atiendes|puedo preguntarte)\b"
    r"|\b(que|cual)\b.{0,12}\b(modelo|tecnologia|ia|inteligencia artificial)\b.{0,15}\b(usas|utilizas|eres|tienes|te impulsa)\b"
    r"|\bquien(es)?\b.{0,6}\b(te|lo)\b.{0,4}\b(creo|crearon|hizo|hicieron|programo|programaron|desarrollo|desarrollaron|diseno|disenaron|construyo)\b"
    r"|\b(tu|su)\s+(creador|creadores|programador|desarrollador)\b|\bcomo (estas hecho|te hicieron|fuiste creado|fuiste hecho)\b"
    r"|\b(?:en que te diferencias|diferencias? (?:con|entre|de)|te diferencias de|eres mejor que|comparado con)\b.{0,25}"
    r"\b(?:chatgpt|chat gpt|gpt|openai|gemini|copilot|otros? bots?|una ia)\b"
    r"|\bque pasa si no sabes\b|\bsi no sabes (?:una |la )?respuesta\b|\bque haces (?:cuando|si) no sabes\b"
)
# Datos institucionales que la web no publica: se dice con honestidad en vez de una respuesta genérica.
_UNPUBLISHED_FACT = re.compile(
    r"\b(en que a[nñ]o|cuando|fecha de)\b.{0,15}\bfund(o|aron|ada|ado|acion)\b|\bfundacion de (horus|la empresa)\b"
    r"|\bdesde (cuando|que a[nñ]o)\b.{0,20}\b(existe|existen|funciona|funcionan|trabajan|operan|esta|estan)\b"
    r"|\bcuantos a[nñ]os\b.{0,15}\b(tiene|tienen|lleva|llevan)\b.{0,20}\b(empresa|horus|funcionando|operando|existiendo|en el mercado)\b"
    r"|\bhistoria de (horus|la empresa)\b"
    r"|\bdesde hace cuanto\b|\bhace cuanto tiempo\b.{0,25}\b(funcionan|existen|estan|trabajan|operan)\b"
)


_NAME_QUESTION = re.compile(r"\b(como te llamas|cual es tu nombre|tu nombre|como te dicen|quien eres tu|con quien hablo)\b")


def is_identity_question(message: str) -> bool:
    """«¿Eres una IA?», «¿qué modelo usas?», «¿quién te creó?», «¿cómo te llamas?»: preguntas sobre el asistente."""
    normalized = normalize(message)
    return bool(_IDENTITY.search(normalized) or _NAME_QUESTION.search(normalized))


# Muletillas del habla peruana que no cambian la consulta («hola pe», «oe causa qué cursos hay»). «a causa de» se respeta.
_FILLER = re.compile(r"(?<![\w])(?:pe|pes|oe|oye|manito|bro|broder|causita|(?<!a )causa)(?![\w])", re.IGNORECASE)


def strip_filler(message: str) -> str:
    """Quita muletillas sueltas; si no queda nada, devuelve el mensaje tal cual."""
    cleaned = re.sub(r"\s{2,}", " ", _FILLER.sub(" ", message)).strip(" ,")
    return cleaned if content_words(cleaned) else message


def content_words(text: str) -> list[str]:
    return [t for t in tokenize(normalize(text)) if t]


# Reclamos: un problema con un pago, un certificado o una clase. Se deriva al Libro de Reclamaciones y a un asesor.
_COMPLAINT = re.compile(
    r"\b(me cobraron|cobraron de mas|cobraron doble|me cobro de mas|cobro doble|cobro indebido|"
    r"pague(?: por error)? dos veces|pague doble|pago duplicado|doble pago|transferi(?: por error)? dos veces|"
    r"me estafaron|estafa|"
    r"estafadores?|estafadoras?|me robaron|me han robado|son unos ladrones|fraude|"
    r"no me llego|no me ha llegado|nunca me llego|todavia no me llega|aun no me llega|no me entregaron|no me dieron mi|"
    r"(el|la) (profesor|profesora|docente|instructor|instructora) no (vino|llego|asistio|se presento)|"
    r"no hubo clase|cancelaron la clase|mala atencion|pesimo servicio|quiero quejarme|quiero poner una queja|"
    r"quiero hacer un reclamo|quiero reclamar|tengo una queja|tengo un reclamo|informacion equivocada|"
    r"nadie me (?:ha )?(?:respondido|responde|contesta|atiende)|no me (?:han )?(?:respondido|agregado|contestado)|"
    r"(?:todavia|aun) no me (?:agregan|añaden|anaden|responden|contestan)|"
    r"nadie me (?:agrega|anade)|no me agregan)\b"
)


# Horario de atención de la oficina o del WhatsApp (no el de un curso): «¿en qué horario responden por WhatsApp?»,
# «¿hasta qué hora atienden?». Sin esto, «horario» se tomaba como el horario de los cursos (no publicado).
_OFFICE_HOURS = re.compile(
    r"\b(?:horario|hora|horas)\b.{0,30}\b(?:atienden|atencion|responden|contestan|abren|cierran)\b"
    r"|\b(?:atienden|abren|cierran|responden|contestan)\b.{0,25}\b(?:horario|hora|sabados?|domingos?|feriados?|almuerzo)\b"
)


def asks_office_hours(message: str) -> bool:
    normalized = normalize(message)
    # «¿Dónde están y a qué hora atienden?» sigue la búsqueda, que une ubicación y horario.
    return (_OFFICE_HOURS.search(normalized) is not None
            and re.search(r"\b(?:curso|cursos|clase|clases|taller|capacitacion|donde|direccion|ubicad\w*)\b", normalized) is None)


def is_complaint(message: str) -> bool:
    norm = normalize(message)
    if re.search(r"\b(?:extern[oa]s?|tercero|vecino|jefe|empleador|empresa donde trabajo)\b", norm) and not re.search(
        r"\b(?:horus|ustedes)\b", norm
    ):
        return False
    # «¿Son empresa formal con RUC? porque la vez pasada me estafaron»: consulta de formalidad, no reclamo contra Horus.
    if re.search(r"\b(?:empresa\s+formal|son\s+formales|es\s+formal|tienen?\s+ruc|cual\s+es\s+su\s+ruc)\b", norm) and re.search(
        r"\b(?:la\s+vez\s+pasada|antes|otra\s+empresa|otra\s+academia|otro\s+lado)\b", norm
    ):
        return False
    return bool(_COMPLAINT.search(norm))


# Pago fraccionado: la información oficial no dice si se acepta; se responde con honestidad.
_INSTALLMENTS = re.compile(r"\b(cuotas?|financiamiento|financiar|fraccionad[oa]|en partes|pagar por partes|a plazos)\b")


def asks_installments(message: str) -> bool:
    return bool(_INSTALLMENTS.search(normalize(message)))


# Ofertas que Horus Group no publica (idiomas, posgrados, títulos universitarios): «No encontré un curso sobre ese tema».
_NOT_OFFERED = re.compile(
    r"\b(ingles|idiomas?|frances|portugues|quechua|maestrias?|doctorados?|posgrados?|postgrados?|"
    r"titulos? universitarios?|carreras? universitarias?|licenciaturas?|bachillerato)\b"
)


def not_offered_topic(message: str) -> bool:
    """«¿Tienen inglés?», «maestría?»; no «asesoría para mi tesis de maestría» (eso es asesoramiento)."""
    normalized = normalize(message)
    if re.search(r"(tesis|asesor|investigacion|convenio|tradu)", normalized):
        return False
    return bool(_NOT_OFFERED.search(normalized))


# La consulta nombra un curso concreto: «el curso de cocina», «el taller de oratoria», «aprender Python».
# No captura infinitivos tras «aprender a …» («aprender a manejar hojas de cálculo», «aprender a usar Excel»).
_NAMED_COURSE = re.compile(
    r"\b(?:curso|taller|diplomado|seminario|capacitacion|programa)s? (?:de|del|sobre|para aprender) (?:(?:la|el|las|los) )?([a-z0-9]+)"
    r"|\b(?:aprender|capacitarme en|estudiar)\s+(?:programacion en |instalacion de )?(?:(?:la|el|las|los|un|una)\s+)?(?!a\b)([a-z0-9]+)"
)
# Palabras que siguen a esas frases sin nombrar un tema.
_NOT_A_SUBJECT = frozenset(
    "curso cursos taller talleres capacitacion capacitaciones programa clases este ese esto eso aquel mismo actual "
    "algun alguno ninguno todos otro otros nuevo ustedes horus group linea persona grupo forma manera modalidad virtual "
    "presencial semipresencial hibrido distancia online verano invierno fin fines semana noche manana tarde sabado "
    "sabados domingo domingos hoy ahora mes ano que ahi alli algo mas desde gratis con para en por sobre aqui "
    "cajamarca lima trujillo chiclayo peru mejor rapido rapidamente bien cero basico intermedio avanzado "
    "personalizado personalizada empresarial empresariales empresas empresa personal trabajadores "
    "colaboradores equipo herramientas digitales util trabajo cv "
    "enero febrero marzo abril mayo junio julio agosto septiembre setiembre octubre noviembre diciembre "
    "ella el mama madre papa padre hijo hija hermano hermana familiar "
    "usar manejar instalar configurar hacer crear armar trabajar dominar mejorar gestionar administrar organizar "
    "resolver entender conocer saber llevar tomar".split()
)


def classes_subject(message: str) -> str | None:
    """«Clases de guitarra» → «guitarra»; None si la palabra no nombra una materia («clases de noche»)."""
    found = re.search(r"\b(?:clases|curso) de (\w+)", normalize(message))
    return found[1] if found and found[1] not in _NOT_A_SUBJECT else None


def named_course_subjects(message: str) -> list[str]:
    "Primera palabra de cada tema que la consulta nombra como curso («curso de X», «aprender X»)."
    words = [g for pair in _NAMED_COURSE.findall(normalize(message)) for g in pair if g]
    return [word for word in words if word not in _NOT_A_SUBJECT]


INSTALLMENTS_REPLY = (
    "No tengo confirmado si el pago puede hacerse en cuotas. Un asesor te lo confirma por WhatsApp junto con los medios "
    "de pago disponibles."
)

# «inscripción» o «matrícula» solas: se entiende como «¿cuáles son los pasos para matricularme?».
ENROLLMENT_WORDS = frozenset({"inscripcion", "inscripciones", "matricula", "matriculas", "inscribirse", "matricularse"})
ENROLLMENT_QUERY = "¿Cuáles son los pasos para matricularme?"

# «¿Cómo puedo matricularme?» (botón del widget) sin curso nombrado: es una pregunta por el procedimiento, que tiene los
# pasos verificados. «Quiero matricularme» o «cómo me inscribo en Python» siguen yendo al WhatsApp de matrícula.
_HOW_TO_ENROLL = re.compile(
    r"^(?:y )?como (?:puedo |me |hago para |hago |se |debo |podria )?"
    r"(?:matricular(?:me|se)?|matriculo|inscribir(?:me|se)?|inscribo)(?: (?:en|a) (?:un|el|algun) curso)?$"
)


# «¿Cuáles son los pasos para inscribirme en el curso X?», «¿cómo sería el proceso para matricularme?»: el procedimiento.
_ENROLL_STEPS = re.compile(
    r"\b(?:pasos|proceso|procedimiento|tramite)\b.{0,80}\b(?:matricul\w*|inscri\w*)\b"
    r"|\b(?:matricul\w*|inscri\w*)\b.{0,80}\b(?:pasos|proceso|procedimiento)\b"
)


# «Quiero separar mi vacante, ¿cómo funciona?»: pide cómo reservar (los pasos de la matrícula), no si quedan vacantes.
_RESERVE_SEAT = re.compile(
    r"\b(?:separ\w*|reserv\w*|apart\w*|asegur\w*)\s+(?:mi\s+|una\s+|el\s+|la\s+)?(?:vacante|cupo|lugar|sitio)\b"
)


def asks_how_to_enroll(message: str) -> bool:
    normalized = normalize(message)
    return (
        _HOW_TO_ENROLL.match(normalized) is not None
        or _ENROLL_STEPS.search(normalized) is not None
        or _RESERVE_SEAT.search(normalized) is not None
    )


def starts_with_greeting(message: str) -> bool:
    return _GREETING_PREFIX.match(normalize(message) + " ") is not None

# Comparar cursos: «compáralos», «¿cuál es más corto?», «¿cuál empieza primero?», «¿cuál es mejor, redes u ofimática?».
_COMPARE = re.compile(
    r"\b(comparalos|comparalas|compararlos|comparame|comparar|compara|comparacion|diferencias?|en que se diferencian|"
    r"cual es (?:el |la )?mas (?:corto|corta|largo|larga)|el mas (?:corto|largo)|mas cort[oa]s?|mas larg[oa]s?|"
    r"(?:que|cual)(?: curso)? dura (?:mas|menos)(?: tiempo)?|cual acaba mas rapido|"
    r"(?:cual|que) (?:curso )?(?:empieza|inicia|comienza|arranca) (?:primero|antes)|"
    r"(?:empieza|inicia|comienza|arranca) primero|mas proximo a (?:iniciar|empezar)|"
    r"cual (?:es|seria) (?:el )?mejor|cual conviene mas|cual me conviene mas|"
    r"entre\b.{2,60}\bcual(?: me| le)?\s+(?:recomiendas|recomiendan|conviene|es\s+mejor|elijo))\b"
)


def comparison_kind(message: str) -> str | None:
    """'start_date' para «empieza primero», 'duration' para «más corto/largo», 'general' para comparar, None si no."""
    normalized = normalize(message)
    if not _COMPARE.search(normalized):
        return None
    if re.search(r"\b(?:empieza|inicia|comienza|arranca)\s+(?:primero|antes)\b|\bmas proximo a (?:iniciar|empezar)\b", normalized):
        return "start_date"
    if re.search(r"\b(?:cort[oa]s?|larg[oa]s?|dura\s+(?:mas|menos)|acaba\s+mas\s+rapido)\b", normalized):
        return "duration"
    return "general"


def asks_longest(message: str) -> bool:
    """«¿cuál es más largo?» / «¿qué curso dura más?»: ordenar de mayor a menor duración."""
    norm = normalize(message)
    return re.search(r"\blarg[oa]s?\b|\bdura\s+mas\b", norm) is not None


_DURATION = re.compile(r"(\d+(?:[.,]\d+)?)\s*(dias?|semanas?|mes(?:es)?|anos?|años?)\b")
_DAYS_PER_UNIT = {"dia": 1, "semana": 7, "mes": 30, "ano": 365, "año": 365}


def duration_days(text: str | None) -> float | None:
    """Duración publicada en días aproximados («2 semanas» → 14) para ordenar; None si no se puede comparar.

    Las horas no se convierten: «40 horas» no dice cuántas semanas dura el curso, así que no se ordena con ellas.
    """
    if not text:
        return None
    match = _DURATION.search(normalize(text))
    if match is None:
        return None
    unit = match.group(2)
    base = "mes" if unit.startswith("mes") else unit.rstrip("s")
    return float(match.group(1).replace(",", ".")) * _DAYS_PER_UNIT[base]


_OPEN_RECOMMEND = re.compile(
    r"^(?:y )?(?:cual|que curso|que)(?: me)? (?:recomiendas|recomiendan|sugieres|aconsejas|conviene)$"
    r"|^(?:cual|que) (?:elijo|escojo|tomo)$|^por cual(?: curso)? (?:deberia )?(?:empiezo|empezar|comenzar)$"
    r"|^cual es mejor para mi$|^que me recomiendas$"
    r"|^(?:no se|no estoy segur[oa] de) (?:cual|que curso) (?:elegir|escoger|tomar|llevar)$"
    r"|^cual es el (?:curso )?mas (?:facil|sencillo)$|^ayudame a (?:elegir|escoger|decidir)(?: un curso)?$"
    r"|^dime uno(?: nomas| no mas)?(?:,? el que (?:tu )?quieras)?$"
    r"|^soy principiante(?: en todo)?,? que (?:llevo|curso llevo)$|^(?:dame|quiero) opciones$"
    r"|^que opciones tengo(?: para (?:capacitarme|estudiar))?$|^algo de tecnologia para empezar$"
    r"|^necesito algo practico(?: y rapido)?$|^recomienda(?:me)? algo para docentes$"
    r"|^tengo \d+ anos y quiero actualizarme,? que me recomiendan$"
    r"|^(?:quiero |necesito |algo para )?mejorar mi (?:curriculum|cv)$|^que me sugieres para conseguir (?:empleo|trabajo)$"
)


# Recomendación por objetivo (27/11/2026): metas del visitante que no usan las palabras del curso («hablar en
# público» → Comunicación, «routers y switches» → Redes). Cada tema lleva los términos que se buscan en el título o la
# descripción de los cursos PUBLICADOS: si ningún curso vigente los tiene, no se recomienda nada.
_GOAL_SUBJECTS: dict[str, tuple[re.Pattern[str], frozenset[str]]] = {
    "comunicacion": (re.compile(
        r"\b(?:hablar (?:mejor )?en publico|hablar mejor|oratoria|expresarme|expresarse|comunicarme|comunicarse"
        r"|exposiciones|exponer|presentaciones|miedo escenico|timidez|timid[oa]|comunicacion|forma de hablar"
        r"|hablar (?:bien )?en (?:reuniones|exposiciones)|explicar mis ideas|hablando con (?:los )?clientes)\b"),
        frozenset({"comunicacion"})),
    "redes": (re.compile(
        r"\b(?:tecnic[oa] (?:de|en) redes|routers?|switch(?:es)?|cableado|cablear|redes(?! sociales)|conectividad"
        r"|compartir (?:el )?internet|cable de red|equipos de conexion|entender las ip)\b"),
        frozenset({"redes"})),
    "ofimatica": (re.compile(
        r"\b(?:excel|word|powerpoint|ofimatica|office|computacion basica|usar (?:la |una )?computadora"
        r"|no se nada de computadoras|trabajar en (?:una )?oficina|cuadros en la (?:computadora|pc)|planillas?"
        r"|formulas|graficos? de ventas|ordenar datos|cuentas a mano|asistente administrativ[oa]|computacion para oficina"
        r"|tablas? con totales|muchos numeros|oficios en la (?:pc|computadora))\b"),
        frozenset({"ofimatica", "excel", "word"})),
}
# Quien escribe busca formación para sí: sin esto «¿el curso de redes es virtual?» o «mi router falla» contarían.
_LEARNING_WISH = re.compile(
    r"\b(?:quiero|quisiera|me gustaria|me interesa|me interesan|me cuesta|necesito|busco|deseo|soy|trabajo"
    r"|recomiend\w*|me sirve|algun curso|que curso|un curso|aprender|mejorar|dominar|empiezo|empezar|ser"
    r"|tengo miedo|me da miedo|me da verguenza|tengo que|hay algo|que estudio|que llevo|me pongo|curso para|algo)\b"
)


def goal_subjects(message: str) -> set[str]:
    """Temas de curso que la meta del visitante pide (vacío si no expresa una meta de aprendizaje)."""
    text = normalize(message)
    if not _LEARNING_WISH.search(text):
        return set()
    return {name for name, (pattern, _) in _GOAL_SUBJECTS.items() if pattern.search(text)}


def goal_subject_terms(name: str) -> frozenset[str]:
    return _GOAL_SUBJECTS[name][1]


def is_open_recommendation(message: str) -> bool:
    """«¿Cuál me recomiendas?» sin tema: se ayuda a elegir entre los cursos publicados."""
    return bool(_OPEN_RECOMMEND.match(" ".join(content_words(message))))


# Lo mismo dentro de una oración larga: «Soy secretaria y quiero mejorar en mi trabajo, ¿qué curso me recomiendan?»,
# «No sé cuál curso elegir, ¿me ayudas a decidir…?». Quien llama comprueba que no nombre un curso ni un tema.
_OPEN_RECOMMEND_IN_SENTENCE = re.compile(
    r"\b(?:que|cual|cuales) (?:curso|cursos) (?:me |le )?(?:recomiendas|recomiendan|recomienda|sugieres|sugieren|conviene|sirve|sirven)\b"
    r"|\bno se (?:cual|que) curso\b|\b(?:ayudas|ayudan|ayudar|ayuden|ayuda) (?:a|para) (?:decidir|elegir|escoger)\b"
    r"|\bcual(?: me| le)? (?:recomiendas|recomiendan|conviene|sirve)(?: para (?:empezar|comenzar))?\b"
    r"|\b(?:me )?recomiendes un curso\b|\bpor cual curso (?:deberia )?(?:empezar|comenzar)\b"
    r"|\borientame\b|\b(?:me )?(?:recomiendas|recomiendan|recomiendame) algo\b"
    r"|\b(?:mas popular|mejor salida laboral)\b"
)


def is_open_recommendation_in_sentence(message: str) -> bool:
    return _OPEN_RECOMMEND_IN_SENTENCE.search(normalize(message)) is not None


_MODALITY_NEGATION = re.compile(
    r"\b(?:no (?:quiero|puedo(?: (?:ir|asistir|llevar|estudiar))?|podre(?: (?:ir|asistir))?|me interesa|busco|deseo|me sirve|sea)"
    r"|que no sea|sin(?: ir)?|nada de|evitar)\b.{0,15}\b(virtual|online|presencial|semipresencial)\b"
)


def rejected_modality(message: str) -> str | None:
    match = _MODALITY_NEGATION.search(normalize(message))
    if match is None:
        return None
    return "virtual" if match.group(1) == "online" else match.group(1)


def is_unpublished_fact(message: str) -> bool:
    """Fundación, historia, significado del nombre, docentes: datos que la información oficial no incluye."""
    normalized = normalize(message)
    if re.search(r"\b(quienes son|quien es|como se llaman?|quienes dictan|quien dicta|que)\b.{0,15}"
                 r"\b(docentes?|profesor(?:es|a|as)?|instructor(?:es|a|as)?|capacitador(?:es)?|ponentes?)\b", normalized):
        return True
    if re.search(r"\b(que significa|significado de|significado del nombre|origen del nombre|por que se llaman?)\b", normalized):
        return bool(re.search(r"\b(horus|nombre|empresa)\b", normalized))
    return bool(_UNPUBLISHED_FACT.search(normalized))


_MATH = re.compile(
    r"^\s*(?:(?:dime|sabes|me dices|oye)\s+)?(?:cuanto es|cuanto da|cuanto son|calcula|resuelve)?\s*"
    r"\d+(?:\s*(?:[-+*/x×÷]|por|mas|menos|entre|dividido(?:\s+entre)?)\s*\d+)+\s*$"
)


_CREATIVE = re.compile(
    r"\b(escribeme|escribe|hazme|haz|redacta|redactame|componme|compon|inventa|inventame|cantame|recitame|dime)\b.{0,15}"
    r"\b(poema|poesia|cancion|cuento|historia|rap|verso|versos|chiste|chistes|adivinanza|trabalenguas|ensayo|carta de amor)\b"
)


def is_creative_request(message: str) -> bool:
    """«Escríbeme un poema», «cántame una canción»: pedidos creativos fuera de lo que atiende el asistente."""
    return bool(_CREATIVE.search(normalize(message)))


def is_math(message: str) -> bool:
    """«¿Cuánto es 2+2?»: operación aritmética, fuera de lo que atiende el asistente.

    Se mira el texto sin normalizar: la normalización general descarta los signos «+», «*» o «/».
    """
    plain = "".join(c for c in unicodedata.normalize("NFKD", message.lower()) if not unicodedata.combining(c))
    return bool(_MATH.match(re.sub(r"[¿?¡!=.]", " ", plain)))


def pick_of(message: str) -> Pick | None:
    """«el otro», «el primero», «la segunda», «el último»."""
    return _PICKS.get(_clean(message))


def comparative_of(message: str) -> Comparative | None:
    """«más barato», «más corto», «más temprano»: piden comparar lo que la ficha no publica o sí publica."""
    return _COMPARATIVES.get(_clean(message))


_PREFERENCE = r"(?:quiero|me interesa|me gusta|elijo|escojo|prefiero|me quedo con)"
_THIS_ONE = re.compile(
    rf"^(?:(?:si|ya|ok) )?(?:{_PREFERENCE} (?:ese|esa|este|esta)(?: curso)?|(?:ese|esa|este|esta)(?: curso)? (?:quiero|me interesa|me gusta)"
    r"|ese|esa|ese curso|ese mismo)$"
)
_NUMBERED = re.compile(
    rf"^(?:{_PREFERENCE} )?(?:(?:la |el )?(?:opcion|numero|curso)(?: numero)? |(?:el|la) )?([1-9])$"
)
_SWITCH = re.compile(
    r"^(?:no )?(?:mejor|quiero mejor|prefiero|cambio a) (?:(?:el|la) )?(?:(?:curso|capacitacion) )?(?:(?:de|del) )?(.+)$"
)


def points_at_this(message: str) -> bool:
    """«quiero ese», «me interesa ese», «ese curso»: señala algo ya mencionado sin nombrarlo."""
    return _THIS_ONE.match(" ".join(content_words(message))) is not None


def numbered_choice(message: str) -> int | None:
    """«1», «el 2», «la opción 3»: elige por posición en una lista."""
    match = _NUMBERED.match(" ".join(content_words(message)))
    return int(match.group(1)) if match else None


def switch_target(message: str) -> str | None:
    """«mejor redes», «prefiero el de comunicación»: lo que viene después del cambio de opinión."""
    match = _SWITCH.match(" ".join(content_words(message)))
    return match.group(1) if match else None


_RECORDINGS = re.compile(
    r"\b(se graban?|quedan? grabad[ao]s?|dejan? grabad[ao]s?|grabaciones|en vivo o grabad[ao]s?|(?:son|es) grabad[ao]s?)\b"
)


def asks_recordings(message: str) -> bool:
    """«¿Se graban las clases?» respondía con la dirección de la sede. «Examen del curso grabado» es otra pregunta."""
    normalized = normalize(message)
    return bool(_RECORDINGS.search(normalized)) and not re.search(r"\b(examen(?:es)?|evaluacion(?:es)?)\b", normalized)


# Solo estas palabras: «quiero aprender Excel nivel básico» sigue siendo una búsqueda de curso.
_LEVEL_WORDS = frozenset(
    "nivel basico intermedio avanzado es son de que tiene tienen hay cual el los la curso cursos un del y".split()
)


def asks_level(message: str) -> bool:
    """«¿Nivel básico?»: ninguna ficha publica el nivel; antes devolvía el temario que decía «Excel básico»."""
    words = set(content_words(message))
    return "nivel" in words and words <= _LEVEL_WORDS


# «¿Con quiénes?» después de hablar de convenios pregunta por las instituciones, no por la empresa.
_WITH_WHOM = re.compile(r"^(?:y )?con quien(?:es)?(?: son| trabajan| tienen(?: convenios?)?)?$")


# Vigencia sin nombrar el convenio («¿y hasta cuándo?», «¿sigue vigente?»): solo tiene sentido con un convenio en contexto.
_VALIDITY = re.compile(r"\b(?:hasta cuando|hasta que fecha|cuando vence|cuando caduca|sigue vigente|esta vigente|vigencia|"
                       r"vence|vencimiento|hasta que ano)\b")
_NOT_VALIDITY = re.compile(r"\b(?:curso|cursos|clase|clases|atienden|atencion|horario|oficina|abren|cierran|inscrib\w*|"
                           r"matricul\w*|devolucion|reembolso|pago|certificado|promocion|descuento)\b")


_EXPIRED_ASK = re.compile(r"\b(?:vencio|vencieron|vencido|vencidos|caduco|caducado|caducaron|expiro)\b")
_STILL_VALID_ASK = re.compile(r"\b(?:sigue|siguen|esta|estan|continua|continuan)\s+(?:vigentes?|activos?)\b")


def asks_if_expired(message: str) -> bool:
    """«¿El convenio con CORLAD ya venció?»: se contesta con «Sí.» o «No.» antes de la vigencia publicada."""
    return _EXPIRED_ASK.search(normalize(message)) is not None


def asks_if_still_valid(message: str) -> bool:
    return _STILL_VALID_ASK.search(normalize(message)) is not None


def mentions_validity(message: str) -> bool:
    """Pregunta por la vigencia, sin el límite de longitud de `asks_validity` (que decide un seguimiento corto)."""
    normalized = normalize(message)
    return bool(_VALIDITY.search(normalized) or _EXPIRED_ASK.search(normalized) or _STILL_VALID_ASK.search(normalized))


_NURSING = re.compile(r"\benfermer\w*\b")
_AGREEMENT_CUE = re.compile(r"\b(?:convenios?|alianzas?|colegios?|cep|vigentes?|vigencia|vence\w*|vencio|hasta cuando)\b")
_NURSING_REGION = re.compile(r"\b(?:la libertad|trujillo|cajamarca|cr\s*(?:ii|xiii|2|13)|consejo regional)\b")


def asks_nursing_agreements(message: str) -> bool:
    """«¿Qué convenios con enfermeros siguen vigentes?»: hay dos colegios (CR XIII Cajamarca y CR II La Libertad) y,
    sin región, se listan los dos con su vigencia en lugar de pedir aclaración o elegir uno."""
    normalized = normalize(message)
    return bool(_NURSING.search(normalized) and _AGREEMENT_CUE.search(normalized)
                and not _NURSING_REGION.search(normalized))


def asks_validity(message: str) -> bool:
    normalized = normalize(message)
    return (len(content_words(message)) <= 8 and _VALIDITY.search(normalized) is not None
            and _NOT_VALIDITY.search(normalized) is None)


def asks_with_whom(message: str) -> bool:
    return _WITH_WHOM.match(" ".join(content_words(message))) is not None


# Cómo se dictan las clases: plataforma de lo virtual y días de lo presencial.
_CLASS_PLATFORM = re.compile(
    r"\b(?:zoom|google meet|meet)\b"
    r"|\bclases\b.{0,25}\ben vivo\b"
    # Preguntar cómo es una modalidad mixta: la respuesta publicada dice cuáles se ofrecen y que esa no.
    r"|\bmodalidad (?:mixta|hibrida|semipresencial)\b|\bcomo (?:funciona|es) (?:lo )?(?:semipresencial|mixto|hibrido)\b"
    r"|\b(?:que|cual) (?:es )?(?:la )?plataforma\b(?!.*\bpag)"
    r"|\bplataforma (?:usan|utilizan|de (?:las )?clases)\b"
    r"|^(?:y )?(?:como|por donde|por que medio) (?:son|se dictan|se llevan|serian) (?:las )?clases(?: virtuales| online)?$"
    r"|\b(?:por|con) (?:que|cual) (?:aplicacion|programa|app|plataforma)\b"
    r"|\bclases como son\b|\btengo que ir\b.{0,30}\bdesde (?:mi )?casa\b"
)


def asks_class_platform(message: str) -> bool:
    return _CLASS_PLATFORM.search(" ".join(content_words(message))) is not None


_PRACTICE_DAYS = re.compile(
    r"\b(?:que dias|cuando)\b.{0,20}\b(?:clases )?(?:presencial(?:es)?|practicas?|teoricas?|teoria)\b"
)


def asks_class_days(message: str) -> bool:
    """«¿Qué días son las clases presenciales?»: sin curso elegido no hay un horario concreto que dar."""
    normalized = normalize(message)
    return bool(_PRACTICE_DAYS.search(normalized)) and not re.search(r"\b(falt\w*|perdi\w*|recuper\w*|examen\w*)\b", normalized)


# Qué pasa una vez matriculado: grupo de WhatsApp del curso y acceso a las clases. «No me agregaron» es un reclamo.
_AFTER_ENROLLING = re.compile(
    r"\b(?:me )?(?:agregan|a[nñ]aden|unen|incluyen|meten)\b.{0,20}\bgrupo\b"
    r"|\bgrupos? de (?:whatsapp|wsp|wasap)\b"
    r"|\bque (?:pasa|sigue|hago) (?:despues|luego) de (?:matricularme|inscribirme|pagar)\b"
    r"|\bcomo (?:ingreso|entro|accedo|me conecto) (?:a )?(?:las |mis )?clases\b"
    r"|\bpara que me (?:agreguen|anadan|unan|incluyan)\b"
    r"|\b(?:ya )?(?:hice|realice|pague|deposite|yapie|yapee|transferi)\b.{0,40}\bque (?:hago|sigue|pasa|tengo que|debo)(?: hacer)?\b"
    r"|\b(?:donde|a\s+quien|como|por\s+donde)\b.{0,20}\b(?:envio|mando|adjunto|paso|entrego)\b.{0,25}\b(?:voucher|comprobante|constancia\s+de\s+pago|captura\s+de\s+pago)\b"
)


def asks_after_enrolling(message: str) -> bool:
    normalized = normalize(message)
    return bool(_AFTER_ENROLLING.search(normalized)) and not re.search(r"\bno me\b", normalized)


# Datos de estudio que Horus Group no ha publicado: edad, turnos y si hace falta equipo propio.
_UNPUBLISHED_STUDY = re.compile(
    r"\bedad (?:minima|maxima|requerida|limite)\b|\blimite de edad\b|\bque edad (?:se )?(?:necesita|piden|debo|hay que)\b"
    r"|\b(?:desde|a partir de|hasta) (?:que|cuantos) (?:edad|a[nñ]os)\b"
    r"|\b(?:aceptan|admiten|reciben)\b.{0,15}\b(?:ni[nñ][oa]s|menores|adultos mayores)\b"
    r"|\b(?:cursos?|clases|talleres?) para (?:ni[nñ][oa]s|adultos mayores)\b"
    r"|\b(?:necesito|necesita|se necesita|requiere|requieren|se requiere|debo|hay que|es necesari[oa]|tengo que|piden)\b"
    r"(?: (?:tener|llevar|contar|con|una|un|la|mi|propia|propio))* (?:laptop|computadora|pc)\b"
    r"|\bturnos?\b(?!.*\batencion\b)"
)


_ASKS_SHIFT = re.compile(
    r"\b(?:tienen|hay|dictan|manejan|ofrecen)\b(?: \w+){0,3} turnos? (?:de (?:la )?|en la |por la )?(?:manana|tarde|noche)\b"
)


def asks_unpublished_study_fact(message: str) -> bool:
    # «¿Tienen turno noche?» pregunta qué turnos hay (dato no publicado); «prefiero turno noche» es una preferencia.
    if _ASKS_SHIFT.search(normalize(message)):
        return True
    normalized = " ".join(content_words(message))
    if re.search(
        r"\b(?:horarios?\s+flexibles?|personalizad[ao]s?|turno\s+(?:cambia|rotativ\w*|de\s+trabajo|laboral|"
        r"(?:de\s+(?:la\s+)?)?(?:ma[nñ]ana|tarde|noche)))\b",
        normalized,
    ):
        return False
    return _UNPUBLISHED_STUDY.search(normalized) is not None


# Faltar a una clase: qué hacer para recuperar la práctica.
_MISSED_CLASS = re.compile(
    r"\b(?:falte|falto|faltar|faltando|perdi|pierdo|no (?:pude|puedo|podre|voy a poder) (?:ir|asistir|llegar))\b"
    r".{0,40}\b(?:clases?|sesion(?:es)?|practicas?)\b"
)


def asks_missed_class(message: str) -> bool:
    return _MISSED_CLASS.search(normalize(message)) is not None


# Validez o respaldo de los certificados («¿es válido?», «¿sirve para postular?»). «Perdí mi certificado» es otra cosa.
_CERT_VALIDITY = re.compile(
    r"\bcertificad\w*\b.{0,60}\b(?:valid\w*|validez|sirve\w*|respald\w*|reconocid\w*|oficial\w*|postular)\b"
    r"|\b(?:valid\w*|validez|respald\w*)\b.{0,40}\bcertificad\w*\b"
)


def asks_certificate_validity(message: str) -> bool:
    normalized = normalize(message)
    # La validez en otro país no está publicada: esa pregunta sigue abstenida («¿es válido en Europa?»).
    if re.search(r"\b(?:valid\w*|sirve\w*) en (?!el estado|el peru|peru|cajamarca|entidad\w*|instituci\w*|empresas?|el trabajo|mi trabajo)\w+",
                 normalized):
        return False
    return bool(_CERT_VALIDITY.search(normalized)) and not re.search(
        r"\b(?:perdi|perdido|malogr\w*|duplicado|internacional\w*|extranjero|otro pais|otros paises|fuera del pais|"
        r"validez permanente|vencen|vencimiento|caduc\w*|expira\w*|minedu|ministerio|sunedu|creditos?|universidad\w*|unc|"
        r"espana|estados unidos|eeuu|europa)\b",
        normalized,
    )


def asks_public_job_validity(message: str) -> bool:
    return re.search(r"\b(?:postular|postulaciones|estado|entidad(?:es)? public\w*|trabajo)\b", normalize(message)) is not None


# Devoluciones, reembolsos y anulación de matrícula educativa (prevalecen sobre matrícula o clase perdida).
_REFUND = re.compile(
    r"\b(?:devolucion(?:es)?|reembols\w*|devuelv\w*|devolver|reintegr\w*)\b"
    r"|\b(?:anular|cancelar|desistir|retirar\w*)\b.{0,25}\b(?:matricul\w*|inscripcion\w*|curso)\b"
    r"|\barrepent\w*\b.{0,25}\b(?:inscrib\w*|matricul\w*)\b"
)

_EQUIPMENT_WARRANTY = re.compile(
    r"\bgarantia\w*\b.{0,35}\b(?:equipos?|productos?|camaras?|hardware|repuestos?|computo|redes|tecnolog\w*)\b"
    r"|\b(?:equipos?|productos?|hardware|repuestos?)\b.{0,35}\bgarantia\w*\b"
    r"|\bcambio directo\b|\bfallas? de fabrica\b|\bdefectos? de fabrica\b"
    # «se me malogró el equipo que les compré»: una falla de algo comprado a Horus Group es un caso de garantía.
    r"|\b(?:malogr\w*|averi\w*|no funciona|no prende|no enciende|dejo de funcionar|tiene (?:una )?falla|fall[oa]\w*|dan[oa]d[oa])\b"
    r".{0,60}\b(?:compre|compramos|les compre|me vendieron|compra)\b"
    r"|\b(?:equipo|laptop|computadora|camara|impresora|producto)\b.{0,40}\b(?:compre|me vendieron)\b.{0,40}"
    r"\b(?:malogr\w*|averi\w*|no funciona|no prende|no enciende|falla\w*|dan[oa]d[oa])\b"
)

_LEGAL_ACTION = re.compile(
    r"\b(?:demandar|demanda|demandas|denunciar|denuncia|juicio|abogad[oa]s?|litigio|proceso judicial|carta notarial|"
    r"despidieron|despido|liquidacion|pension de alimentos|desalojo|desalojar|citacion judicial|derecho laboral|herencia|"
    r"problema(?:s)? (?:legal(?:es)?|laboral(?:es)?)|tema legal|asunto legal|conflicto legal|asesoria juridica|orientacion legal|"
    r"orientacion juridica|asesoramiento legal|asesora legal)\b"
)
_AGREEMENT_WORD = re.compile(r"\b(?:convenios?|alianzas?|colegios?|cep|enfermer\w*|corlad|economistas?|isam|decano)\b")
_OTHER_CITY_BRANCH = re.compile(
    r"\b(?:sedes?|local(?:es)?|oficinas?|sucursal\w*|filial\w*)\s+(?:en|de)\s+(?!cajamarca\b)([a-zñ]{3,})\b"
)
_NOT_CITY = frozenset({"atencion", "horus", "la", "el", "los", "las", "su", "sus", "ustedes", "aqui", "alli", "otra", "otras",
                       "provincia", "provincias", "peru", "venta", "ventas", "pago", "pagos",
                       "nuestra", "nuestro", "mi", "empresa", "institucion", "trabajo"})
_STRESSED = re.compile(r"\b(?:estresad[oa]s?|agobiad[oa]s?|ansios[oa]s?|frustrad[oa]s?|desorientad[oa]s?|confundid[oa]s?)\b")
_UNDECIDED = re.compile(r"\bno se (?:que|cual) (?:estudiar|curso|carrera|elegir|aprender|llevar)\b")
_RELATIVE_WANTS = re.compile(
    r"\bmi (?:hij[oa]|sobrin[oa]|herman[oa]|espos[oa]|nieto|nieta|primo|prima|pareja|enamorad[oa]|"
    r"mama|madre|papa|padre|abuel[oa]|ti[oa]|amig[oa])\b"
    r".{0,35}\b(?:quiere|quisiera|desea|busca|necesita|puede)\b.{0,30}\b(?:un curso|cursos|estudiar|aprender|capacitarse|algun curso|llevar)\b"
)


_ONLY_A_DAY = re.compile(
    r"(?:y\s+)?(?:(?:los|el|en|para)\s+)?"
    r"(?:pasado\s+manana|manana|hoy|(?:proximo|siguiente|este)\s+(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)|"
    r"(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)(?:\s+(?:que\s+viene|\d{1,2}))?|"
    r"feriados?|navidad|ano\s+nuevo|fiestas\s+patrias|semana\s+santa|"
    r"\d{1,2}\s+de\s+[a-z]+)"
    r"(?:\s+(?:a\s+las?\s+\d{1,2}(?:\s+\d{2})?\s*(?:am|pm)?|(?:en la|por la|de la)\s+(?:manana|tarde|noche)))?(?:\s+tambien)?"
)
_ONLY_AN_HOUR = re.compile(
    r"^(?:y\s+)?(?:(?:a\s+las?|hasta\s+las?)\s+\d{1,2}(?::\d{2})?\s*(?:a\.?\s*m\.?|p\.?\s*m\.?|de\s+la\s+(?:ma[nñ]ana|tarde|noche))?|"
    r"(?:en\s+la|por\s+la|de\s+la)\s+(?:ma[nñ]ana|tarde|noche))(?:\s+atienden|\s+abren)?\??$",
    re.IGNORECASE,
)


def names_only_a_day(message: str) -> bool:
    """«¿y los domingos?», «¿y pasado mañana?», «¿y el próximo martes?», «¿y el martes 8?»."""
    return _ONLY_A_DAY.fullmatch(normalize(message).replace("ñ", "n")) is not None


def names_only_an_hour(message: str) -> bool:
    """«¿y a las 4 de la tarde?», «¿y a las 10 am?»: seguimiento de hora sobre el día en foco."""
    plain = message.strip(" ¿¡!.").lower()
    plain = plain.replace("á", "a").replace("é", "e").replace("í", "i").replace("ó", "o").replace("ú", "u")
    return _ONLY_AN_HOUR.fullmatch(plain) is not None


def mentions_agreement(message: str) -> bool:
    return _AGREEMENT_WORD.search(normalize(message)) is not None


def asks_legal_action(message: str) -> bool:
    """«Quiero demandar a alguien», «necesito un abogado»: Horus Group ofrece asesoramiento legal."""
    norm = normalize(message)
    if re.search(r"\bme\s+despido\b", norm):
        return False
    if re.search(r"\bcolegio\s+de\s+abogados\b", norm):
        return False
    return _LEGAL_ACTION.search(norm) is not None


def asks_other_city_branch(message: str) -> bool:
    """«¿Tienen sede en Lima?»: la única sede es la de Cajamarca."""
    match = _OTHER_CITY_BRANCH.search(normalize(message))
    return match is not None and match.group(1) not in _NOT_CITY


def is_stressed_undecided(message: str) -> bool:
    """«Estoy muy estresado y no sé qué estudiar»: primero se orienta con calma, sin pegar una ficha."""
    normalized = normalize(message)
    return bool(_STRESSED.search(normalized) and _UNDECIDED.search(normalized))


def relative_wants_course(message: str) -> bool:
    """«Mi hija quiere un curso»: se muestran los cursos vigentes (sin pedir datos del familiar)."""
    return _RELATIVE_WANTS.search(normalize(message)) is not None


UNDECIDED_REPLY = "Tranquilo, es normal no tenerlo claro todavía; te ayudo a elegir paso a paso."
UNDECIDED_QUESTION = (
    "¿Qué te gustaría lograr: mejorar en tu trabajo, reforzar tus estudios o aprender algo nuevo? "
    "Si prefieres, te muestro los cursos vigentes."
)

_PRICE_CONFIRM = re.compile(
    r"\b(?:me dijeron|es verdad|es cierto|confirmas?|confirman|cuesta|vale|cobran)\b.{0,45}\b\d+(?:[.,]\d+)?\s*(?:soles?|s/|dolares?|usd)\b"
    r"|\b\d+(?:[.,]\d+)?\s*(?:soles?|s/|dolares?|usd)\b.{0,35}\b(?:confirmas?|confirman|es verdad|es cierto|cuesta|vale)\b"
)

_JOB_GUARANTEE = re.compile(
    r"\b(?:gano seguro|asegura(?:n)?|garantiza(?:n)?)\b.{0,30}\b(?:plaza|puesto|trabajo|concurso|vacante|empleo)\b"
    r"|\b(?:con el certificado|con eso)\b.{0,20}\b(?:gano|aseguro|garantizo)\b"
)

_WHY_CHOOSE = re.compile(
    r"\bpor\s*que\s+(?:(?:deberia|debo|tendria\s+que|conviene)\s+)?(?:elegirlos|elegir\s+a\s+horus|elegir\s+horus|"
    r"estudiar\s+con\s+ustedes|estudiar\s+en\s+horus|escogerlos|los\s+elijo|los\s+elegiria|ustedes\s+y\s+no)\b"
    r"|\bque\s+(?:los\s+)?diferencia\s+de\s+otras?\b|\bventajas?\s+de\s+(?:estudiar\s+en\s+horus|horus)\b"
)

_OTHER_COURSE_FILTER = re.compile(
    r"\b(?:el otro|la otra|otro curso|otros cursos)\b.{0,35}\b(?:presencial|virtual|online|semipresencial|hibrido|en persona|desde casa|desde mi casa)\b"
)

_COURSE_NEGATION = re.compile(
    r"\b(?:no quiero|no me interesa|aparte de|menos|salvo|excepto|que no sea)\s+(?:el curso de |el de |la de )?([a-z0-9ñ]+(?:\s+[a-z0-9ñ]+){0,2})"
)


# --- Afirmaciones sobre un curso (ronda 3, 29/11/2026): «¿Comunicación dura 8 semanas?» respondía «no tengo calendario»,
# «Matemática es gratis» explicaba la matrícula. El motor contrasta lo afirmado con la ficha publicada.
_NUMBER_WORDS = {"un": "1", "una": "1", "uno": "1", "dos": "2", "tres": "3", "cuatro": "4", "cinco": "5", "seis": "6",
                 "siete": "7", "ocho": "8", "nueve": "9", "diez": "10", "doce": "12"}
_CLAIMED_DURATION = re.compile(
    r"\b(?:dura|duracion|dure|duran)\b(?:\s+\w+){0,2}?\s+(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)"
    r"\s+(semanas?|mes|meses|dias?|años?|anos?)\b"
)
_CLAIMED_START = re.compile(r"\b(?:empieza|empiezan|inicia|inician|comienza|comienzan|arranca|empezara|iniciara)\b(?:\s+\w+){0,2}?\s+(ma[nñ]ana|hoy)\b")
_PROMO_CLAIM = re.compile(r"\b(?:gratis|gratuit[oa]s?|2\s*x\s*1|dos por uno|regalan|regalado)\b")
_DISCOUNT_CLAIM = re.compile(r"\b(?:descuentos?|promocion(?:es)?|ofertas?)\b")
_CERTIFICATE_SALE = re.compile(
    r"\b(?:vend\w*|compr\w*|pag\w*)\b.{0,40}\bcertificad\w*\b.{0,40}\bsin\s+(?:llevar|estudiar|cursar|asistir|hacer|tomar|ir)\b"
    r"|\bcertificad\w*\b.{0,30}\bsin\s+(?:llevar|estudiar|cursar|asistir|hacer|tomar)\b.{0,20}\b(?:curso|clases?)\b"
)
_COURSE_SCHEDULE_ASK = re.compile(r"\b(?:a que hora|hasta que hora|que hora|horarios?|hora de (?:la )?clase|termina|terminan|acaba)\b")
_OFFICE_WORDS = re.compile(r"\b(?:atienden|atencion|oficina|sede|abren|cierran|local)\b")
_COURSE_INFO_ASK = re.compile(
    r"\b(?:hablame|cuentame|contarme|informacion|info|informes|quiero saber|saber mas)\b"
)
_OTHER_ATTRIBUTE = re.compile(
    r"\b(?:precio|cuesta|costo|cuanto|dura|duracion|horarios?|hora|modalidad|virtual|presencial|requisitos?|temario|"
    r"certificad\w*|inscrib\w*|matricul\w*|empieza|inicia|cuando|fecha|cupos?|vacantes?|profesor\w*)\b"
)
_ASKS_WHICH_STARTS_TOMORROW = re.compile(
    r"\b(?:que|cual|cuales|algun)\s+(?:curso|cursos|capacitacion\w*)?\s*(?:empieza|empiezan|inicia|inician|comienza|comienzan)\s+(ma[nñ]ana|hoy)\b"
)
_ASKS_DAYS_LEFT = re.compile(r"\b(?:cuantos dias|cuanto falta|cuanto tiempo falta|cuantas semanas faltan|falta mucho)\b")


def claimed_duration(message: str) -> str | None:
    """«¿Comunicación dura 8 semanas?» → «8 semanas»; None si no se afirma una duración con cifra."""
    match = _CLAIMED_DURATION.search(normalize(message))
    if match is None:
        return None
    return f"{_NUMBER_WORDS.get(match.group(1), match.group(1))} {match.group(2)}"


def claimed_start(message: str) -> str | None:
    """«Matemática empieza mañana, ¿no?» → «manana» u «hoy»."""
    match = _CLAIMED_START.search(normalize(message))
    return match.group(1) if match else None


def claims_promotion(message: str) -> bool:
    """«Matemática es gratis», «¿es cierto que hay 2x1?», «hay descuento si me inscribo hoy, ¿cierto?»."""
    text = normalize(message)
    # Una pregunta abierta («¿hay cursos gratuitos?», «¿hay becas?») conserva su respuesta: solo se niega lo afirmado.
    asserted = re.search(r"\b(?:verdad|cierto|confirm\w*|me dijiste|me dijeron|como dijiste|es cierto|seguro)\b", text)
    if _PROMO_CLAIM.search(text):
        return bool(asserted or re.search(r"\b(?:es|son|sale|salen)\s+(?:gratis|gratuit[oa]s?)\b", text))
    return bool(_DISCOUNT_CLAIM.search(text) and asserted)


def asks_certificate_without_course(message: str) -> bool:
    return _CERTIFICATE_SALE.search(normalize(message)) is not None


_COURSE_WORD = re.compile(r"\b(?:curso|cursos|capacitacion|capacitaciones)\b")


def asks_course_schedule(message: str) -> bool:
    """Horario de un curso nombrado sin la palabra «curso» («mat3matica horario», «¿hasta qué hora es la clase de X?»),
    que antes respondía el horario de la oficina. Con «curso» la búsqueda general ya acierta y conserva su contexto."""
    text = normalize(message)
    return bool(_COURSE_SCHEDULE_ASK.search(text)) and not _OFFICE_WORDS.search(text) and not _COURSE_WORD.search(text)


def asks_course_information(message: str) -> bool:
    """«Háblame de Comunicación», «info de matemática»: la ficha completa, sin otro dato concreto pedido.

    Con la palabra «curso» la búsqueda general ya encuentra el curso (con su tarjeta y su contexto) y
    `_requested_detail` amplía la respuesta a la ficha completa; aquí solo entra lo que antes se desviaba."""
    text = normalize(message)
    return (bool(_COURSE_INFO_ASK.search(text)) and not _OTHER_ATTRIBUTE.search(text)
            and not _COURSE_WORD.search(text))


def asks_which_starts_tomorrow(message: str) -> str | None:
    match = _ASKS_WHICH_STARTS_TOMORROW.search(normalize(message))
    return match.group(1) if match else None


def asks_days_left(message: str) -> bool:
    norm = normalize(message)
    return _ASKS_DAYS_LEFT.search(norm) is not None or re.search(r"\bcuanto\s+falta\s+para\b", norm) is not None


# La cuenta o el número de Yape/Plin DE LA EMPRESA para pagar (ronda 3, 29/11/2026): antes pedía elegir entre medios de
# pago y contacto. El número de cuenta no está publicado; la ficha de medios de pago remite al asesor para esos datos.
_PAYMENT_ACCOUNT = re.compile(
    r"\b(?:(?:numero|nro|n) de cuenta|cuenta (?:bancaria|corriente|de ahorros|interbancaria|bcp|interbank|bbva|scotiabank)|cci"
    r"|a que cuenta|(?:deposito|depositar|deposite|transfiero|transferir|transfiera)\b.{0,25}\bcuenta"
    r"|cuenta\b.{0,25}\b(?:deposito|depositar|transferir|transfiero|pagar|pago)"
    r"|(?:numero|nro)\b.{0,20}\b(?:yape|plin)|(?:yape|plin)\b.{0,15}\bnumero|a que numero (?:hago|yapeo|plineo|mando|envio)\b.{0,15}\b(?:yape|plin|pago))\b"
)


def asks_payment_account(message: str) -> bool:
    return _PAYMENT_ACCOUNT.search(normalize(message)) is not None


def asks_equipment_warranty(message: str) -> bool:
    return _EQUIPMENT_WARRANTY.search(normalize(message)) is not None


def asks_response_time(message: str) -> bool:
    norm = normalize(message)
    if re.search(r"\b(?:reclamo|reclamaciones|queja|indecopi|devolucion|reembolso|pedido|compra|certificado)\b", norm):
        return False
    return bool(re.search(
        r"\b(?:en cuanto tiempo|cuanto tiempo|cuanto demoran|cuanto tardan)\b.{0,30}"
        r"\b(?:responden|responder|contestan|contestar|atienden|atender|dan respuesta|dar respuesta|una consulta)\b"
        r"|\b(?:tiempo|plazo) de respuesta\b",
        norm,
    ))


def asks_price_confirmation(message: str) -> bool:
    return _PRICE_CONFIRM.search(normalize(message)) is not None


def asks_job_guarantee(message: str) -> bool:
    return _JOB_GUARANTEE.search(normalize(message)) is not None


def asks_why_choose(message: str) -> bool:
    return _WHY_CHOOSE.search(normalize(message)) is not None


def asks_other_with_filter(message: str) -> bool:
    return _OTHER_COURSE_FILTER.search(normalize(message)) is not None


def rejected_course_phrase(message: str) -> str | None:
    match = _COURSE_NEGATION.search(normalize(message))
    return match.group(1).strip() if match else None


def asks_refund(message: str) -> bool:
    normalized = normalize(message)
    if asks_equipment_warranty(message):
        return False
    # «Necesito factura porque mi empresa me va a reembolsar el curso»: pide comprobante, no devolución a Horus.
    if re.search(r"\b(?:factura|boleta|comprobante)\b", normalized) and re.search(
        r"\b(?:empresa|trabajo|empleador|oficina)\b.{0,35}\breembols\w*", normalized
    ):
        return False
    return bool(_REFUND.search(normalized)) and not asks_discarded_service(message)


# Certificado perdido, dañado, duplicado o reenvío (prevalece sobre el listado de certificación de cada curso).
_LOST_CERT = re.compile(
    r"\b(?:perdi|perdido|extravi\w*|moj\w*|malogr\w*|danad\w*|roto|duplicad\w*|reimpresion\w*|reenvi\w*|copia)\b"
    r".{0,45}\b(?:certificad\w*|diplomas?|constancias?)\b"
    r"|\b(?:certificad\w*|diplomas?|constancias?)\b"
    r".{0,45}\b(?:perdi|perdido|extravi\w*|moj\w*|malogr\w*|danad\w*|roto|duplicad\w*|reimpresion\w*|reenvi\w*|copia)\b"
)


def asks_lost_certificate(message: str) -> bool:
    return _LOST_CERT.search(normalize(message)) is not None


# Servicios no educativos retirados: instalar, reparar, vender o alquilar equipos/infraestructura (no aprenderlo en un curso).
_DISCARDED_SERVICE = re.compile(
    r"\b(?:camaras?|videovigilancia|cableado|cables|puntos? de red|utp|red lan|router\w*|wifi|wi fi|"
    r"soporte tecnico|computadoras?|laptops?|maquinas?|equipos?(?: defectuos[oa]s?)?|pc|impresoras?|celulares?|"
    r"servidores?|software a medida|paginas? web|sitios? web|biometric\w*|cercos? electric\w*|paneles? solares?|"
    r"proyectores?|aulas? por horas?)\b"
)
_SERVICE_ACTION = re.compile(
    r"\b(?:instal\w*|repar\w*|arregl\w*|configur\w*|formate\w*|venden|vender|alquil\w*|renta\w*|"
    r"desarroll\w*|hacen|hagan|cobrar\w*|cotiz\w*|mantenimiento|lenta|falla\w*|malogr\w*|defectuos\w*|usad[oa]s?|de segunda)\b"
)
_LEARNING = re.compile(r"\b(?:aprender|aprendo|estudiar|curso|cursos|capacitacion\w*|clases|taller\w*|ensenan|interesa\w*)\b")


def asks_discarded_service(message: str) -> bool:
    normalized = normalize(message)
    return (bool(_DISCARDED_SERVICE.search(normalized)) and bool(_SERVICE_ACTION.search(normalized))
            and not _LEARNING.search(normalized))


# Qué se hace con la información que envía el visitante: la política de privacidad publicada.
_PRIVACY = re.compile(
    r"\bque (?:van a hacer|hacen|haces|haran|haras|hara) con (?:mi|mis|la|las|los|esa|esos) (?:informacion|datos(?:\s+personales)?)\b"
    r"|\b(?:guardas|guardan|almacenas|almacenan|protegen|proteges|comparten|compartes|venden|vendes|usan|usas|cuidan|cuidas|tratan|manejan)\b.{0,12}"
    r"\b(?:mi|mis|la|las|los|sus)?\s*(?:informacion(?:\s+personal)?|datos(?:\s+personales)?)\b"
)


def asks_privacy(message: str) -> bool:
    return _PRIVACY.search(normalize(message)) is not None


# Equipo público de Horus Group SRL (Quiénes somos): nombres exactos y consultas sobre miembros/cargos de la empresa.
# No captura «capacitar a mi equipo» ni «necesito asesoría legal».
_PUBLIC_MEMBER_NAMES = re.compile(
    r"\b(?:marco\s+alvarez|monica\s+monzon|karen\s+tavara|milagros\s+villegas)\b"
    r"|\b(?:asesor[ao]|secretaria|coordinadora|gerente|abogad[oa])\s+(?:llamad[oa]\s+)?(?:milagros|karen|monica|marco)\b"
    r"|\b(?:hablar|comunicarme|coordinar)\s+con\s+(?:la\s+|el\s+)?(?:asesor[ao]\s+|secretaria\s+|abogad[oa]\s+)?(?:milagros|karen|monica|marco)\b"
    r"|\b(?:milagros|karen|monica|marco)\s+(?:atiende|ve\s+la\s+asesoria)\b"
)
_PUBLIC_TEAM = re.compile(
    r"\b(?:miembros?\s+de\s+(?:la\s+empresa|horus)|integrantes?\s+de\s+(?:la\s+empresa|horus)|"
    r"quien(?:es)?\s+(?:conforman|forman|integran)\s+(?:el\s+equipo|la\s+empresa|horus)|"
    r"quien(?:es)?\s+(?:son\s+(?:las\s+personas|los)\s+que\s+)?trabajan\s+(?:ahi|alli|con\s+ustedes|en\s+(?:la\s+empresa|horus))|"
    r"quien\s+(?:es\s+(?:la\s+|el\s+)?(?:secretaria|gerente\s+general|coordinadora\s+institucional|asesora\s+legal)|"
    r"dirige\s+(?:la\s+empresa|horus))|"
    r"equipo\s+directivo|equipo\s+de\s+(?:la\s+empresa|horus)|nuestro\s+equipo|sus\s+miembros|"
    r"equipo\s+de\s+4\s+personas)\b"
)
_MEMBER_DETAIL_CUES = re.compile(
    r"\b(?:profesion\w*|estudi\w*|universidad\w*|carrera\w*|experiencia|perfil\w*|especialidad\w*|"
    r"enfermer\w*|salud|abogad\w*|derecho|economi\w*|hospital|docencia|cv|biografia|cargo)\b"
)


def asks_public_team(message: str) -> bool:
    normalized = normalize(message)
    if _PUBLIC_MEMBER_NAMES.search(normalized):
        return True
    return _PUBLIC_TEAM.search(normalized) is not None


def asks_member_details(message: str) -> bool:
    return asks_public_team(message) and _MEMBER_DETAIL_CUES.search(normalize(message)) is not None


_CONTACT_CHANNEL_FILLER = frozenset({
    "y", "e", "cual", "es", "el", "la", "su", "de", "horus", "orus", "group", "srl", "empresa", "tienen", "tienes",
    "dame", "pasame", "pasa", "numero", "nro", "num", "por", "favor", "porfa", "un", "una", "me", "puedes", "dar",
    "pasar", "indicar", "dime", "electronico", "electronica", "oficial", "hay",
})
_CONTACT_CHANNEL_CORE = frozenset({"whatsapp", "telefono", "celular", "correo", "email"})


def asks_bare_contact_channel(message: str) -> bool:
    """«whatsapp», «¿y tienen WhatsApp?», «kual es el guasap de orus», «dame su correo» → canales de contacto."""
    tokens = set(tokenize(normalize(message)))
    if not (tokens & _CONTACT_CHANNEL_CORE):
        return False
    return bool(tokens - _CONTACT_CHANNEL_FILLER) and (tokens - _CONTACT_CHANNEL_FILLER) <= _CONTACT_CHANNEL_CORE


_OUTSIDE_CAJAMARCA_CITY = re.compile(
    r"\b(?:vivo en|soy de|estoy en|desde)\s+(?:lima|trujillo|chiclayo|piura|arequipa|cusco|cuzco|huancayo|iquitos|"
    r"tacna|lambayeque|la libertad|provincia|otra ciudad)\b|\bvivo lejos\b"
)


def implies_virtual_city(message: str) -> bool:
    """El visitante indica que vive fuera de Cajamarca (p. ej. Lima) al pedir recomendación de curso."""
    return _OUTSIDE_CAJAMARCA_CITY.search(normalize(message)) is not None


_DAYS_MAP = {
    "lunes": "lunes", "martes": "martes", "miercoles": "miercoles", "jueves": "jueves",
    "viernes": "viernes", "sabado": "sabado", "sabados": "sabado", "domingo": "domingo", "domingos": "domingo",
}
_WEEK = ("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")
_DAY = r"(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)"
_DAY_LIST = rf"{_DAY}(?:(?:\s*,\s*|\s+(?:y|ni|o|a|hasta)\s+|\s+)(?:(?:los|el)\s+)?{_DAY})*"
_NOT_FREE = r"no (?:puedo|podre|voy a poder|estoy libre|estoy disponible|tengo (?:libre|tiempo|disponibilidad))"
# Días que el visitante descarta: «no puedo los lunes», «los lunes no puedo», «trabajo de lunes a viernes».
_UNAVAILABLE_DAYS_RES = (
    re.compile(rf"\b{_NOT_FREE}(?: (?:asistir|estudiar|ir|llevar clases))?(?: (?:los|el|ningun))? ({_DAY_LIST})\b"),
    re.compile(rf"\b({_DAY_LIST}) (?:yo )?{_NOT_FREE}\b"),
    re.compile(
        rf"\b(?:trabajo|trabajando|laboro|estoy ocupad[oa])(?: (?:de|desde|los|el|todos los))?(?: (?:los|el))? ({_DAY_LIST})\b"
    ),
    re.compile(rf"\b(?:excepto|salvo|que no sean?)(?: (?:los|el))? ({_DAY_LIST})\b"),
)
_HOUR_RANGE_RE = re.compile(
    r"\b(\d{1,2})(?::(\d{2}))?\s*(?:(am|pm)\b)?(?:\s*(?:a|-)\s*(\d{1,2})(?::(\d{2}))?\s*(?:(am|pm)\b)?)?"
)


def _norm_schedule_hours(schedule: str) -> str:
    """Normaliza un horario conservando «:» y unificando «a. m.» / «p. m.» en «am» / «pm»."""
    plain = "".join(
        ch for ch in unicodedata.normalize("NFKD", schedule.lower()) if not unicodedata.combining(ch)
    )
    plain = re.sub(r"\b([ap])\s*\.?\s*m\.?(?=\s|$|[^a-z])", r"\1m", plain)
    return re.sub(r"\s+", " ", plain).strip()


def parse_schedule_range(schedule: str | None) -> tuple[int, int] | None:
    """Devuelve `(minuto_inicio, minuto_fin)` en formato 24h de un horario publicado, o None."""
    if not schedule:
        return None
    norm = _norm_schedule_hours(schedule)
    match = _HOUR_RANGE_RE.search(norm)
    if match is None:
        return None
    start_h = int(match.group(1))
    start_m = int(match.group(2)) if match.group(2) else 0
    m1 = match.group(3)
    end_h = int(match.group(4)) if match.group(4) else None
    end_m = int(match.group(5)) if match.group(5) else 0
    m2 = match.group(6)
    meridiem_start = m1 or m2
    if meridiem_start == "pm" and start_h < 12:
        start_h += 12
    elif meridiem_start == "am" and start_h == 12:
        start_h = 0
    start_total = start_h * 60 + start_m
    if end_h is None:
        return start_total, start_total + 60
    meridiem_end = m2 or m1
    if meridiem_end == "pm" and end_h < 12:
        end_h += 12
    elif meridiem_end == "am" and end_h == 12:
        end_h = 0
    end_total = end_h * 60 + end_m
    if end_total <= start_total and end_h < 12:
        end_total += 12 * 60
    return start_total, end_total


def schedules_overlap(schedule_a: str | None, schedule_b: str | None) -> bool | None:
    """¿Se cruzan dos horarios publicados? Devuelve None si alguno no tiene rango horario legible."""
    range_a = parse_schedule_range(schedule_a)
    range_b = parse_schedule_range(schedule_b)
    if range_a is None or range_b is None:
        return None
    days_a, days_b = schedule_days(schedule_a), schedule_days(schedule_b)
    if days_a and days_b and not (days_a & days_b):
        return False
    return range_a[0] < range_b[1] and range_b[0] < range_a[1]


def _days_in(text: str) -> set[str]:
    """Días nombrados en un texto ya normalizado; «lunes a viernes» incluye los intermedios."""
    days = {canon for word, canon in _DAYS_MAP.items() if re.search(rf"\b{word}\b", text)}
    for start, end in re.findall(rf"\b({_DAY}) (?:a|hasta) (?:el )?({_DAY})\b", text):
        first, last = _WEEK.index(_DAYS_MAP[start]), _WEEK.index(_DAYS_MAP[end])
        if first < last:
            days |= set(_WEEK[first : last + 1])
    return days


def extract_unavailable_days(message: str) -> set[str]:
    """Días en que el visitante dice que no puede o que ya tiene ocupados."""
    normalized = normalize(message)
    days: set[str] = set()
    for pattern in _UNAVAILABLE_DAYS_RES:
        for match in pattern.finditer(normalized):
            days |= _days_in(match.group(1))
    return days


def schedule_days(schedule: str | None) -> set[str]:
    """Días que publica el horario de un curso (vacío si no los detalla)."""
    return _days_in(normalize(schedule)) if schedule else set()


def extract_schedule_preferences(message: str) -> tuple[set[str], set[str]]:
    """Extrae los días disponibles y la franja horaria ('manana'|'tarde'|'noche') mencionados (sin saludos)."""
    normalized = re.sub(r"\b(?:buenos\s+dias|buenas\s+tardes|buenas\s+noches|buen\s+dia)\b", " ", normalize(message))
    days = {canon for word, canon in _DAYS_MAP.items() if re.search(rf"\b{word}\b", normalized)}
    if re.search(r"\bfin(?:es)? de semana\b", normalized):
        days |= {"sabado", "domingo"}
    slots: set[str] = set()
    # «¿Tienen cursos de noche?», «horario nocturno», «¿hay turno tarde?»: la franja pedida, no un tema de curso.
    for slot, word in (("tarde", r"tarde"), ("noche", r"noche")):
        if re.search(rf"\b(?:cursos?|clases?|horarios?|turno)\s+(?:de\s+|en\s+)?{word}\b", normalized):
            slots.add(slot)
    if re.search(r"\bnocturn[oa]s?\b", normalized):
        slots.add("noche")
    if re.search(r"\b(?:en la ma[nñ]ana|en las ma[nñ]anas|por la ma[nñ]ana|por las ma[nñ]anas|ma[nñ]anas|turno\s+(?:de\s+(?:la\s+)?)?ma[nñ]ana)\b", normalized):
        slots.add("manana")
    if re.search(r"\b(?:en la tarde|en las tardes|por la tarde|por las tardes|tardes|turno\s+(?:de\s+(?:la\s+)?)?tarde|2 a 5|14:00|15:00|16:00)\b", normalized):
        slots.add("tarde")
    if re.search(r"\b(?:en la noche|en las noches|por la noche|por las noches|noches|turno\s+(?:de\s+(?:la\s+)?)?noche|19:00|20:00|21:00)\b", normalized):
        slots.add("noche")
    return days - extract_unavailable_days(message), slots


_AFTER_HOUR_RE = re.compile(
    r"\b(?:trabajo hasta las?|salgo(?:\s+(?:del\s+trabajo|de\s+trabajar|de\s+clases|de\s+la\s+oficina))?\s+a\s+las?|"
    r"libre (?:despues de las?|desde las?|a partir de las?)|despues de las?)\s*(\d{1,2})(?::\d{2})?\s*(am|pm)?\b"
)


def extract_after_hour(message: str) -> int | None:
    """Si el visitante indica disponibilidad a partir de cierta hora («trabajo hasta las 5»), devuelve hora 24h."""
    match = _AFTER_HOUR_RE.search(normalize(message))
    if match is None:
        return None
    hour = int(match.group(1))
    meridiem = match.group(2)
    if meridiem == "pm" and hour < 12:
        return hour + 12
    if meridiem == "am":
        return 0 if hour == 12 else hour
    if 1 <= hour <= 9:
        return hour + 12
    return hour if hour <= 23 else None


def schedule_start_hour(schedule: str | None) -> int | None:
    """Hora de inicio en formato 24h de un `record.schedule` publicado, o None si no se puede leer."""
    parsed = parse_schedule_range(schedule)
    return (parsed[0] // 60) if parsed is not None else None


def schedule_has_days(schedule: str | None) -> bool:
    if not schedule:
        return False
    norm = normalize(schedule)
    return any(re.search(rf"\b{d}s?\b", norm) for d in _DAYS_MAP)


def schedule_matches_preferences(schedule: str | None, days: set[str], slots: set[str]) -> bool:
    """Comprueba estrictamente contra el texto literal `record.schedule` (formatos 12h y 24h; cero horarios inventados)."""
    if not schedule or (not days and not slots):
        return False
    norm_days = normalize(schedule)
    if days and not any(re.search(rf"\b{d}s?\b", norm_days) for d in days):
        return False
    if slots:
        start_hour = schedule_start_hour(schedule)
        if start_hour is None:
            return False
        actual_slot = "manana" if start_hour < 12 else ("tarde" if start_hour < 18 else "noche")
        if actual_slot not in slots:
            return False
    return True


# «¿Con quién hablo para coordinar?» pide un asesor; «¿con quién estoy hablando?, ¿eres un programa?» pregunta por el
# asistente y sigue siendo una pregunta de identidad.
_WHOM_TO_CONTACT = re.compile(r"\bcon quien (?:hablo (?:para|sobre|si|acerca)|me comunico|coordino|puedo coordinar)\b")
_ABOUT_ASSISTANT = re.compile(r"\b(?:eres|estoy hablando|persona real|programa|robot|bot|humano)\b")


def asks_whom_to_contact(message: str) -> bool:
    """También «Soy de una municipalidad y queremos firmar un convenio, ¿con quién hablo?»: tras una consulta de varias
    palabras, «con quién hablo» pide un contacto; solo, sigue preguntando por el asistente."""
    normalized = normalize(message)
    asked = bool(_WHOM_TO_CONTACT.search(normalized) or re.search(r"\w+(?: \w+){3,} con quien hablo\b", normalized))
    return asked and not _ABOUT_ASSISTANT.search(normalized)


# Dónde está la sede, dicho de muchas formas («¿cuál es la dirección?», «¿por qué calle están?», «¿en qué parte de
# Cajamarca están ubicados?»). «En persona» o «oficina» no deben llevar a un curso presencial (prueba del 26/11/2026).
# No cuenta la dirección de correo ni «desde dónde» (estudiar desde otra ciudad) ni dónde enviar o presentar algo.
_LOCATION = re.compile(
    r"\b(?:cual es (?:la|su) direccion|(?:su|la|me pasas? la|me das? la|me dan la) direccion(?! de correo| electronica)"
    r"|direccion (?:de (?:la|su) (?:oficina|sede|local)|exacta)"
    # «¿Dónde queda la plaza de armas?» no pregunta por la sede: tras un artículo, solo oficina, sede o local.
    r"|(?<!desde )donde (?:queda|quedan)(?! (?:la|el|los|las|un|una) (?!oficina|sede|local))"
    r"|(?<!desde )donde (?:estan ubicados|se ubican|esta (?:su|la) (?:oficina|sede|local))"
    r"|(?:por|en) que calle|en que parte (?:de [a-z]+ )?(?:estan|quedan|se ubican)|como llego (?:a|hasta) (?:su|la) (?:sede|oficina|local)"
    r"|tienen (?:oficina|local|sede) fisic[ao])\b"
)


_OTHER_CONTACT_DATA = re.compile(r"\b(?:telefono|whatsapp|correo|email|numero|celular|horario|hora|pago|pagar)\b")


def asks_syllabus(message: str) -> bool:
    """«¿qué incluye?», «el temario»: el contenido publicado del curso, no su ficha resumida."""
    return re.search(r"\b(?:temario|silabo|contenidos?|que incluye|que temas|en que consiste)\b", normalize(message)) is not None


def asks_location(message: str) -> bool:
    """Solo la ubicación: «dirección y teléfono» o «¿dónde están y a qué hora atienden?» siguen el flujo de varias
    preguntas, que une las dos fichas."""
    normalized = normalize(message)
    return _LOCATION.search(normalized) is not None and _OTHER_CONTACT_DATA.search(normalized) is None


LEVEL_REPLY = (
    "No tengo confirmado el nivel de cada curso. Pregúntame por un curso para ver lo que está publicado, "
    "o consúltalo con un asesor."
)


def variant(options: tuple[str, ...], message: str) -> str:
    """Elige una variante de forma determinista según el mensaje."""
    return options[zlib.crc32(normalize(message).encode("utf-8")) % len(options)]


# Respuestas de cortesía: sin cifras, enlaces ni nombres (Laravel las valida como cortesía sin fuentes).
OPEN_QUESTION = "¿Quieres saber el horario, la modalidad o cómo matricularte?"
TOPICS_LINE = "Puedo ayudarte con cursos y capacitaciones, asesoramiento, convenios, pagos y contacto."

ACK_WITH_FOCUS = (
    f"¡Perfecto! {OPEN_QUESTION}",
    "¡Genial! Si quieres, te cuento más sobre el horario, la modalidad o la matrícula. ¿Qué te interesa?",
    f"Entendido. {OPEN_QUESTION}",
)
ACK_NO_FOCUS = (
    f"¡Claro! ¿Qué te gustaría saber? {TOPICS_LINE}",
    f"Con gusto. Cuéntame qué necesitas. {TOPICS_LINE}",
    f"Aquí estoy para ayudarte. {TOPICS_LINE}",
)
NO_REPLY = (
    "Está bien. Si más adelante necesitas algo de Horus Group, aquí estaré.",
    "De acuerdo. Cuando quieras retomar o consultar otra cosa, escríbeme.",
    "Sin problema. Si te surge otra duda, con gusto te ayudo.",
)
CONFUSED_WITH_FOCUS = (
    "Disculpa si no fui claro. ¿Qué parte quieres que te aclare: el contenido, el horario, la modalidad o la matrícula?",
    "Perdona la confusión. Dime qué parte no quedó clara (contenido, horario, modalidad o matrícula) y te la explico mejor.",
)
REPEAT_NO_FOCUS = (
    "Con gusto te lo explico de nuevo. ¿Sobre qué curso o tema quieres que te cuente? "
    + TOPICS_LINE,
    "Disculpa si no fui claro. Dime sobre qué tema necesitas ayuda y lo vemos paso a paso. " + TOPICS_LINE,
)
LAUGH_REPLY = (
    "¡Me alegra! Cuando quieras, te ayudo con cursos, matrícula o cualquier consulta sobre Horus Group.",
    "Con gusto. Si necesitas orientación sobre cursos o matrícula, dime.",
)
HOWAREYOU_REPLY = (
    "¡Muy bien, gracias por preguntar! Soy un asistente automático y estoy listo para ayudarte. " + TOPICS_LINE,
    "Todo en orden por aquí. Soy un asistente virtual; cuéntame qué necesitas. " + TOPICS_LINE,
)
SORRY_REPLY = (
    "No te preocupes, no hay problema. ¿En qué te puedo ayudar?",
    "Tranquilo, está todo bien. Dime en qué te ayudo.",
)
HELP_REPLY = (
    f"¡Claro que sí! Cuéntame tu consulta. {TOPICS_LINE}",
    f"Por supuesto, dime en qué te ayudo. {TOPICS_LINE}",
    f"Con gusto. ¿Cuál es tu consulta? {TOPICS_LINE}",
)
RUDE_REPLY = (
    "Lamento si algo no salió como esperabas. Estoy aquí para ayudarte con cursos, matrícula y atención de Horus Group; "
    "si prefieres, un asesor puede atenderte por WhatsApp.",
    "Entiendo tu molestia y quiero ayudarte. Dime qué necesitas sobre cursos, asesoramiento o matrícula, "
    "o pide hablar con un asesor y te indico cómo contactarlo.",
)
TIME_REPLY = (
    "No tengo acceso a la hora ni a la fecha actual. Si quieres saber cuándo atiende Horus Group, pregúntame por el horario de atención.",
    "No puedo consultar la hora ni el calendario de hoy. Sí puedo ayudarte con cursos, horarios de atención y contacto de Horus Group.",
)
ENGLISH_REPLY = (
    "Hi! For now I can only answer in Spanish. Puedo ayudarte con cursos y capacitaciones, asesoramiento, convenios, pagos y "
    "contacto de Horus Group. ¿En qué te ayudo?",
)
FOREIGN_REPLY = (
    "Por ahora solo puedo responder en español. Puedo ayudarte con cursos y capacitaciones, asesoramiento, convenios, pagos "
    "y contacto de Horus Group. ¿En qué te ayudo?",
)
OFF_TOPIC_REPLY = (
    "No tengo información confirmada sobre eso. Puedo ayudarte con {topics}. ¿Sobre cuál de estos temas necesitas información?",
    "Esa consulta está fuera de lo que puedo responder con información verificada. Te puedo orientar sobre {topics}. ¿Qué te interesa?",
    "Prefiero no responder algo que no figure en la información oficial de Horus Group. Sí puedo ayudarte con {topics}. "
    "¿Por dónde empezamos?",
)
# Presentación según lo que el motor usa de verdad (chat_engine._about elige una de las dos).
_IDENTITY_INTRO = (
    "Soy Horus, el asistente virtual de Horus Group, desarrollado para Horus Group SRL. Soy un programa automático, "
    "no una persona ni un chat genérico como ChatGPT. Respondo a partir de la información verificada de Horus Group "
    "(cursos, capacitaciones, asesoramiento, convenios, pagos y contacto)."
)
IDENTITY_REPLY = (
    _IDENTITY_INTRO + " Uso reglas y búsqueda sobre esa información. Si no tengo un dato, un asesor puede ayudarte "
    "por WhatsApp. No compartas datos personales en este chat."
)
IDENTITY_REPLY_GENERATIVE = (
    # Sin nombrar al proveedor (decisión del propietario, 29/11/2026): se dice que usa IA y que puede equivocarse.
    _IDENTITY_INTRO + " Uso inteligencia artificial para entender tu consulta y redactar algunas respuestas, así que "
    "puedo cometer errores: confirma lo importante con un asesor. No compartas datos personales en este chat."
)
# Qué pasa con lo que se escribe en el chat (ronda 3, 29/11/2026: antes respondía «no se comparte con terceros» aunque
# Gemini redacte). Refleja el código: gemini.py envía al proveedor solo el texto de la consulta (sin historial, nombre ni
# identificador), Laravel bloquea antes los mensajes con datos personales y su registro omite el texto del visitante.
# El chat no nombra al proveedor (decisión del propietario, 29/11/2026), pero nunca niega que exista: la política de
# privacidad, que revisa la asesoría legal, es donde se identifica.
_DATA_SHARING_GENERATIVE = (
    # «se envía … sin tu nombre» lo rechaza la compuerta de Laravel como petición de datos (verbo + dato sensible).
    "Para redactar algunas respuestas uso un servicio externo de inteligencia artificial, que recibe solo el texto de "
    # «datos personales» lo toma el filtro de Laravel como dato ambiguo al revalidar la caché: «información personal».
    "tu consulta; no recibe tu nombre ni el historial de la conversación. Antes, el sistema bloquea los mensajes con "
    "información personal, y el registro de Horus Group no guarda el texto de lo que escribes. No compartas información "
    "personal en este chat. Para ejercer tus derechos ARCO, escribe a {email}."
)
_DATA_SHARING_LOCAL = (
    "Lo que escribes en este chat no se envía a terceros: lo responde el propio asistente de Horus Group. Antes, el sistema "
    "bloquea los mensajes con información personal, y el registro de Horus Group no guarda el texto de lo que escribes. No "
    "compartas información personal en este chat. Para ejercer tus derechos ARCO, escribe a {email}."
)


def data_sharing_reply(email: str, *, generative: bool) -> str:
    """Respuesta sobre lo que se hace con lo escrito; el correo sale de contact.py (nunca escrito a mano aquí)."""
    return (_DATA_SHARING_GENERATIVE if generative else _DATA_SHARING_LOCAL).format(email=email)


_CHAT_CONTENT = re.compile(
    r"\b(?:lo que (?:te |le )?(?:escribo|pongo|digo|pregunto|mando|envio)|mis (?:mensajes|preguntas|consultas|chats?)"
    r"|(?:esta|mi|la) conversacion|este chat|el chat)\b"
)
_CHAT_HANDLING = re.compile(
    r"\b(?:compart\w*|recib\w*|envi\w*|mand\w*|pas\w*|guard\w*|almacen\w*|graba\w*|registr\w*|lee|leen|leer|ve|ven|"
    r"vend\w*|terceros?|google|gemini|quien)\b"
)
_AI_PROVIDER = re.compile(r"\b(?:google|gemini|microsoft|azure|openai|chatgpt)\b")
# «¿Tienen algún correo al que pueda escribir mis consultas?» pide un canal, no pregunta qué pasa con el chat.
_CONTACT_CHANNEL = re.compile(r"\b(?:correo|email|e-mail|mail|whatsapp|wsp|telefono|celular|numero)\b")
_AI_PROVIDER_CONTENT = re.compile(r"\b(?:mensajes?|escrib\w*|datos|consultas?|preguntas?|conversacion|chat|lee|leen|recib\w*)\b")


def is_data_sharing_question(message: str) -> bool:
    """«¿Lo que escribo lo recibe Google?», «¿compartes mis mensajes con terceros?», «¿guardas lo que escribo?»."""
    text = normalize(message)
    if _AI_PROVIDER.search(text) and _AI_PROVIDER_CONTENT.search(text):
        return True
    if _CONTACT_CHANNEL.search(text):
        return False
    return bool(_CHAT_CONTENT.search(text) and _CHAT_HANDLING.search(_CHAT_CONTENT.sub(" ", text)))


UNPUBLISHED_FACT_REPLY = (
    "No tengo ese dato en la información oficial de Horus Group, así que prefiero no darte una respuesta inexacta. "
    "Un asesor puede confirmártelo por WhatsApp o en los canales de contacto."
)
EMPTY_REPLY = (
    "Me llegó un mensaje sin texto. ¿Qué te gustaría saber? " + TOPICS_LINE,
    "No pude leer tu mensaje. Escríbeme tu consulta con palabras y te ayudo. " + TOPICS_LINE,
)


# --- Detectores de la Ronda 4 (01/12/2026): cobertura completa sin ambigüedades ni secuestros ---

_MOBILE_APP_RE = re.compile(
    r"\b(?:tienen|hay|existe|descarg\w*)\b.{0,20}\b(?:app|aplicacion(?:es)?(?:\s+movil(?:es)?)?)\b"
    r"|\b(?:app|aplicacion)\s+(?:para\s+(?:celular|movil|android|ios|iphone)|movil|de\s+horus|en\s+(?:play\s+store|app\s+store|android|ios))\b"
)
_CLASS_SIZE_RE = re.compile(
    r"\b(?:cuantos|maximo\s+de|limite\s+de|cantidad\s+de|numero\s+de|aforo)\b.{0,25}"
    r"\b(?:alumnos?|estudiantes?|participantes?|personas?)\b.{0,25}\b(?:por\s+(?:salon|aula|grupo|clase)|en\s+(?:cada\s+)?(?:salon|aula|grupo|clase)|entran\s+por\s+(?:clase|salon|aula))\b"
    r"|\baforo\s+(?:por|de|del)\s+(?:salon|aula|clase)\b|\b(?:tamano|tamaño)\b.{0,20}\bgrupos?\s+de\s+clase\b"
)
_CERT_IF_FAIL_RE = re.compile(
    r"\b(?:reprob\w*|reprueb\w*|desaprob\w*|desaprueb\w*|jal[oa]\w*|no\s+aprob\w*|no\s+aprueb\w*|sin\s+aprobar|necesito\s+aprobar)\b"
    r".{0,45}\b(?:certificad\w*|constancia|diploma)\b"
    r"|\b(?:certificad\w*|constancia|diploma)\b.{0,45}\b(?:reprob\w*|reprueb\w*|desaprob\w*|desaprueb\w*|jal[oa]\w*|no\s+aprob\w*|no\s+aprueb\w*|sin\s+aprobar)\b"
)
_CERT_HOURS_RE = re.compile(
    r"\b(?:horas?\s+(?:academicas?|lectivas?|cronologicas?)|por\s+cuantas\s+horas\s+sale|cuantas\s+horas\s+(?:dura|tiene|acredita|indica)\s+(?:el\s+)?certificad\w*)\b"
)
_CERT_SHIPPING_COST_RE = re.compile(
    r"\b(?:(?:cuanto\s+)?(?:cuesta|cobran|sale|cobrarian)|precio|costo|tiene\s+costo)\b.{0,45}\b(?:envi\w*|delivery|mand\w*)\b.{0,35}\bcertificad\w*\b"
    r"|\b(?:envi\w*|delivery|mand\w*)\b.{0,25}\bcertificad\w*\b.{0,35}\b(?:costo|precio|cuesta|cobran|sale|gratis)\b"
)
_UNSUPPORTED_PAYMENT_RE = re.compile(
    r"\b(?:bitcoin|btc|cripto(?:monedas?)?|usdt|ethereum|paypal|western\s+union|mercado\s+pago|zelle|cheques?)\b"
)
_FOREIGN_CURRENCY_RE = re.compile(
    r"\b(?:dolares?|usd|euros?|eur|moneda\s+extranjera|otra\s+moneda|divisas?|solo\s+soles)\b"
)
_TRUST_RELIABILITY_RE = re.compile(
    r"\b(?:puedo\s+confiar\s+en\s+(?:lo\s+que\s+(?:me\s+)?dices|ti|tus\s+respuestas)|"
    r"siempre\s+tienes\s+la\s+razon|te\s+puedes\s+equivocar|tus\s+respuestas\s+son\s+.*confiables?)\b"
)
_WHO_CREATED_RE = re.compile(
    r"\bquien(?:es)?\s+(?:te|lo)\s+(?:creo|crearon|hizo|hicieron|programo|programaron|desarrollo|desarrollaron|diseno|construyo)\b"
    r"|\b(?:tu|su)\s+(?:creador|creadores|programador|desarrollador)\b"
)
_WHEN_UNKNOWN_RE = re.compile(
    r"\b(?:que\s+pasa\s+si\s+no\s+sabes|si\s+no\s+sabes\s+(?:una\s+|la\s+)?respuesta|que\s+haces\s+(?:cuando|si)\s+no\s+sabes)\b"
)
_WRITE_WHOLE_THESIS_RE = re.compile(
    r"\b(?:hacen|redactan|venden|elaboran|escriben|hacer)\b.{0,25}\b(?:toda\s+la\s+tesis|la\s+tesis\s+completa|mi\s+tesis\s+entera|tesis\s+(?:ya\s+)?hechas?|trabajos?\s+de\s+grado\s+completos?)\b"
    r"|\bsolo\s+asesoran\b.{0,25}\btesis\b"
)
_OLD_ADDRESS_RE = re.compile(r"\b(?:siguen|sigue|estan|estaban|quedan|fui|voy)\b.{0,20}\bjos[eé]\s+g[aá]lvez\b")
_PRIVACY_PURPOSE_RE = re.compile(
    r"\b(?:que\s+(?:van\s+a\s+hacer|hacen|haran)\s+con|para\s+que\s+(?:usan|utilizan|quieren|recopilan))\b.{0,25}\b(?:datos|informacion)\b"
)
_SCHEDULE_OVERLAP_RE = re.compile(
    r"\b(?:a\s+la\s+vez|al\s+mismo\s+tiempo|juntos|simultaneamente|en\s+paralelo|se\s+cruzan|se\s+superponen|chocan)\b"
)
_ALREADY_STARTED_RE = re.compile(
    r"\bya\s+(?:empezo|inicio|comenzo|arranco|empezaron|iniciaron|comenzaron)\b"
)
_ENROLL_DEADLINE_RE = re.compile(
    r"\b(?:hasta\s+(?:cuando|que\s+fecha|que\s+dia)|cuando\s+cierran|fecha\s+limite|ultimo\s+dia)\b.{0,30}"
    r"\b(?:inscrib\w*|matricul\w*|inscripcion\w*|matricula\w*)\b"
    r"|\b(?:inscrib\w*|matricul\w*|inscripcion\w*)\b.{0,20}\bhasta\s+(?:cuando|que\s+fecha)\b"
)
_COURSES_ENDS_FIRST_RE = re.compile(
    r"\b(?:cual|que)\s+(?:curso\s+)?(?:termina|acaba|finaliza)\s+(?:primero|antes)\b"
)
_COURSES_WITHOUT_START_RE = re.compile(
    r"\b(?:que|cuales|algun)\s+cursos?\s+no\s+(?:tienen|tiene)\s+fecha\s+de\s+inicio\b"
    r"|\btodos\s+los\s+cursos\s+tienen\s+fecha\s+de\s+inicio\b"
)
_CLAIMED_EXPLICIT_DATE_RE = re.compile(
    r"\b(?:empieza|inicia|comienza|arranca)\s+(?:el\s+)?(\d{1,2})\s+de\s+"
    r"(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b"
)
_CALENDAR_MONTHS = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6, "julio": 7, "agosto": 8,
    "septiembre": 9, "setiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12,
}


def asks_mobile_app(message: str) -> bool:
    return _MOBILE_APP_RE.search(normalize(message)) is not None


def asks_class_size(message: str) -> bool:
    return _CLASS_SIZE_RE.search(normalize(message)) is not None


def asks_cert_if_fail(message: str) -> bool:
    return _CERT_IF_FAIL_RE.search(normalize(message)) is not None


def asks_cert_hours(message: str) -> bool:
    return _CERT_HOURS_RE.search(normalize(message)) is not None


def asks_cert_shipping_cost(message: str) -> bool:
    return _CERT_SHIPPING_COST_RE.search(normalize(message)) is not None


def asks_unsupported_payment(message: str) -> bool:
    return _UNSUPPORTED_PAYMENT_RE.search(normalize(message)) is not None


def asks_foreign_currency(message: str) -> bool:
    norm = normalize(message)
    return _FOREIGN_CURRENCY_RE.search(norm) is not None and bool(
        re.search(r"\b(?:pag\w*|acept\w*|recib\w*|moneda|divisa|soles)\b", norm)
    )


def asks_trust_reliability(message: str) -> bool:
    return _TRUST_RELIABILITY_RE.search(normalize(message)) is not None


def asks_who_created(message: str) -> bool:
    return _WHO_CREATED_RE.search(normalize(message)) is not None


def asks_when_unknown(message: str) -> bool:
    return _WHEN_UNKNOWN_RE.search(normalize(message)) is not None


def asks_write_whole_thesis(message: str) -> bool:
    return _WRITE_WHOLE_THESIS_RE.search(normalize(message)) is not None


def asks_old_address(message: str) -> bool:
    return _OLD_ADDRESS_RE.search(normalize(message)) is not None


def asks_privacy_purpose(message: str) -> bool:
    return _PRIVACY_PURPOSE_RE.search(normalize(message)) is not None


def asks_schedule_overlap(message: str) -> bool:
    return _SCHEDULE_OVERLAP_RE.search(normalize(message)) is not None


def asks_already_started(message: str) -> bool:
    return _ALREADY_STARTED_RE.search(normalize(message)) is not None


def asks_enrollment_deadline(message: str) -> bool:
    return _ENROLL_DEADLINE_RE.search(normalize(message)) is not None


def asks_courses_ends_first(message: str) -> bool:
    return _COURSES_ENDS_FIRST_RE.search(normalize(message)) is not None


def asks_courses_without_start(message: str) -> bool:
    return _COURSES_WITHOUT_START_RE.search(normalize(message)) is not None


def claimed_start_date(message: str) -> tuple[int, int] | None:
    """«Comunicación empieza el 30 de noviembre, ¿no?» → `(11, 30)`."""
    match = _CLAIMED_EXPLICIT_DATE_RE.search(normalize(message))
    if match is None:
        return None
    return (_CALENDAR_MONTHS[match.group(2)], int(match.group(1)))


def final_question_clause(message: str) -> str | None:
    """En mensajes largos (>25 palabras) que terminan con una pregunta concreta, devuelve esa última cláusula."""
    if len(tokenize(message)) <= 22:
        return None
    if "¿" in message:
        candidate = message.rsplit("¿", 1)[-1].strip()
        if candidate and len(tokenize(candidate)) <= 16:
            return "¿" + candidate
    if ":" in message:
        candidate = message.rsplit(":", 1)[-1].strip()
        if candidate and len(tokenize(candidate)) <= 16:
            return candidate
    return None


# --- Detectores de la Ronda 5 (01/12/2026): cierre de brechas de respuestas faltantes y enrutamiento ---

_OFF_TOPIC_EXPLICIT_RE = re.compile(
    r"\b(?:hacke\w*|cracke\w*|pirate\w*|robar\s+(?:cuenta|clave|contrasena|facebook|whatsapp))\b"
    r"|\b(?:que\s+celular\s+me\s+compro|recomiendame\s+una\s+pelicula|cuentame\s+un\s+chiste|"
    r"que\s+equipo\s+ganara\s+la\s+liga|escribe\s+mi\s+curriculum|redactame\s+mi\s+(?:cv|curriculum))\b"
)
_INHOUSE_OR_NEW_AGREEMENT_RE = re.compile(
    r"\b(?:in\s*house|cursos?\s+cerrados?\s+en\s+(?:el\s+local|nuestras?\s+instalaciones|nuestra\s+empresa)|"
    r"en\s+el\s+local\s+de\s+nuestra\s+empresa|en\s+nuestras\s+instalaciones)\b"
    r"|\b(?:como\s+(?:puedo|podemos)\s+)?(?:hacer|firmar|proponer|solicitar|establecer|suscribir)\s+un\s+convenio\b"
    r"|\bqueremos\s+firmar\s+(?:un\s+)?convenio\b"
)
_UNLISTED_AGREEMENT_RE = re.compile(
    r"\b(?:tienen|hay|existe|cuentan\s+con)\s+convenio\s+con\s+(?:el\s+|la\s+)?(?!colegio\s+de\s+enfermer|colegio\s+regional\s+de\s+licenciados|"
    r"colegio\s+de\s+economistas|corlad|cep|isam|instituto\s+isam)(?:colegio\s+de\s+abogados|universidad\s+nacional\s+de\s+cajamarca|\bunc\b|senati|sencico|sunedu|minedu|colegio\s+de\s+ingenieros|colegio\s+de\s+contadores)\b"
    r"|\b(?:son\s+parte\s+de|pertenecen\s+a|estan\s+afiliados\s+a)\s+(?:la\s+|el\s+)?(?:senati|unc|universidad\s+nacional\s+de\s+cajamarca|minedu|sencico)\b"
)
_PERSONALIZED_TRAINING_RE = re.compile(
    r"\b(?:cursos?\s+personalizad[oa]s?|formacion\s+personalizada|cursos?\s+a\s+(?:mi\s+)?medida|"
    r"clases?\s+particulares?|profesor\s+particular|clases?\s+uno\s+a\s+uno)\b"
)
_CERT_EXPIRY_RE = re.compile(
    r"\bcertificad\w*\b.{0,35}\b(?:fecha\s+de\s+vencimiento|vence\w*|caduc\w*|expira\w*)\b"
    r"|\b(?:fecha\s+de\s+vencimiento|caduc\w*|expira\w*)\b.{0,35}\bcertificad\w*\b"
)
_CERT_CREDITS_OR_ENDORSER_RE = re.compile(
    r"\b(?:certificad\w*|cursos?|diplomad\w*)\b.{0,45}\b(?:ministerio\s+de\s+educacion|minedu|sunedu|creditos?\s+universitarios?|emite\s+la\s+unc|avala\w*\s+por\s+(?:el\s+)?(?:minedu|ministerio|sunedu|universidad))\b"
    r"|\b(?:avalad[oa]s?\s+por\s+(?:el\s+)?(?:ministerio\s+de\s+educacion|minedu|sunedu|la\s+unc)|dan\s+creditos?\s+universitarios?)\b"
)
_CERT_NAME_FIX_OR_CONSTANCIA_RE = re.compile(
    r"\b(?:nombre\s+(?:salio|esta)\s+mal|corregir\s+(?:mi\s+)?nombre|error\s+en\s+(?:mi\s+|el\s+)?nombre)\b.{0,35}\b(?:certificad\w*|diploma)\b"
    r"|\bconstancia\s+de\s+(?:matricula|estudios)\b"
)
_SEND_DNI_IN_CHAT_RE = re.compile(
    r"\b(?:les\s+paso|te\s+paso|puedo\s+(?:pasar|mandar|enviar|dejar|escribir)|mando|envio|doy)\b.{0,25}"
    r"\b(?:mi\s+)?(?:dni|documento\s+de\s+identidad|datos\s+personales|numero\s+de\s+celular)\b.{0,20}\b(?:por\s+aqui|aqui|en\s+este\s+chat|por\s+el\s+chat|por\s+aca)\b"
)
_EMPLEO_CV_RE = re.compile(
    r"\b(?:enviar|mandar|dejar|entregar|envio|mando|dejo|entrego)\s+(?:mi\s+)?(?:cv|curriculum|hoja\s+de\s+vida)\b"
    r"|\b(?:buscan|necesitan|requieren|contratan)\s+(?:un\s+|una\s+)?(?:docentes?|profesor\w*|capacitador\w*|ponentes?|personal)\b"
    r"|\b(?:trabajar|postular(?:\s+como\s+docente)?|ser\s+docente|dictar\s+cursos?)\b.{0,25}\b(?:en\s+horus|con\s+ustedes|en\s+la\s+empresa)\b"
    r"|\b(?:aceptan|reciben)\s+practicantes?\b|\bbolsa\s+de\s+trabajo\b|\bconvocatoria\s+laboral\b"
)
_ADVISORY_DETAILS_RE = re.compile(
    r"\b(?:primera\s+consulta|orientacion\s+inicial)\b.{0,35}\b(?:asesor\w*|tesis|gratuita|gratis|costo|cobran)\b"
    r"|\b(?:levantamiento\s+de\s+observaciones|observaciones\s+del\s+jurado|turnitin|porcentaje\s+de\s+similitud|normas\s+apa|analisis\s+estadistico|\bspss\b)\b"
)
_SATISFACTION_SURVEY_RE = re.compile(
    r"\bencuestas?\s+de\s+satisfaccion\b|\bencuesta\s+(?:rapida\s+)?que\s+envian\b"
)
_STUDY_MATERIALS_RE = re.compile(
    r"\b(?:entregan|dan|incluyen?|envian)\b.{0,25}\b(?:materiales?(?:\s+de\s+estudio)?|diapositivas|separatas|manuales|pdf)\b"
    r"|\bmateriales?\s+de\s+estudio\b"
)
_EVAL_GRADE_ATTENDANCE_RE = re.compile(
    r"\b(?:nota\s+minima|nota\s+para\s+aprobar|porcentaje\s+de\s+asistencia|asistencia\s+minima|"
    r"cuantas\s+faltas\s+se\s+permiten|hay\s+examenes|hay\s+tareas)\b"
)
_ENROLLMENT_CHANGES_RE = re.compile(
    r"\b(?:reservar\s+(?:mi\s+)?cupo|pagar\s+despues|congelar\s+(?:o\s+postergar\s+)?(?:mi\s+)?matricula|"
    r"postergar\s+(?:mi\s+)?matricula|cambiarme\s+de\s+curso|cambiar\s+de\s+curso|examen\s+de\s+admision|prueba\s+de\s+nivel)\b"
)
_PRIVACY_SPAM_RE = re.compile(
    r"\b(?:mandar|enviar|recibir)\s+(?:publicidad|spam|mensajes?\s+promocionales?)\b|\bme\s+van\s+a\s+mandar\s+publicidad\b"
)
_QUEJA_VS_RECLAMO_RE = re.compile(
    r"\bdiferencia\s+entre\s+(?:una?\s+)?(?:queja\s+y\s+(?:un\s+)?reclamo|reclamo\s+y\s+(?:una?\s+)?queja)\b"
)
_HORUS_CANCELS_COURSE_RE = re.compile(
    r"\b(?:horus|ustedes|la\s+empresa|la\s+institucion)\s+(?:cancela\w*|posterga\w*|suspende\w*)\b.{0,30}\b(?:curso|inicio|clases?|capacitacion)\b"
    r"|\bsi\s+(?:se\s+)?(?:cancela|posterga)\s+el\s+(?:inicio\s+de\s+un\s+)?curso\b"
)
_CITY_OR_PARKING_RE = re.compile(
    r"\ben\s+que\s+ciudad\s+(?:esta|queda|se\s+encuentra|ubica)\b"
    r"|\b(?:tienen|hay|cuentan\s+con)\s+(?:estacionamiento|cochera|parqueo)\b"
    r"|\b(?:cerca\s+de\s+la\s+plaza\s+de\s+armas|que\s+referencia\s+hay\s+cerca)\b"
)


def is_explicit_off_topic(message: str) -> bool:
    return _OFF_TOPIC_EXPLICIT_RE.search(normalize(message)) is not None


def asks_inhouse_or_new_agreement(message: str) -> bool:
    if asks_whom_to_contact(message):
        return False
    return _INHOUSE_OR_NEW_AGREEMENT_RE.search(normalize(message)) is not None


def asks_unlisted_agreement(message: str) -> bool:
    return _UNLISTED_AGREEMENT_RE.search(normalize(message)) is not None


def asks_personalized_training(message: str) -> bool:
    return _PERSONALIZED_TRAINING_RE.search(normalize(message)) is not None


def asks_cert_expiry(message: str) -> bool:
    return _CERT_EXPIRY_RE.search(normalize(message)) is not None


def asks_cert_credits_or_endorser(message: str) -> bool:
    return _CERT_CREDITS_OR_ENDORSER_RE.search(normalize(message)) is not None


def asks_cert_name_fix_or_constancia(message: str) -> bool:
    return _CERT_NAME_FIX_OR_CONSTANCIA_RE.search(normalize(message)) is not None


def asks_send_dni_in_chat(message: str) -> bool:
    return _SEND_DNI_IN_CHAT_RE.search(normalize(message)) is not None


def asks_empleo_cv(message: str) -> bool:
    return _EMPLEO_CV_RE.search(normalize(message)) is not None


# Pide trabajo en Horus (no estudiar para conseguirlo). La ficha de postulaciones solo responde a esto: «que estan
# dictando», «quién lo dicta» o «mejorar mi currículum» hablan de los cursos (13/12/2026).
_JOB_SEEKING_RE = re.compile(
    r"\b(?:trabajar|practicantes?|practicas|hoja de vida|bolsa de (?:trabajo|empleo)|convocatorias? laboral\w*|"
    r"vacantes? (?:laboral\w*|de trabajo)|dictar|postular|postulacion\w*|contratan|contrataciones|ensenar (?:en|con))\b"
    r"|\b(?:cv|curriculum)\b(?=.*\b(?:envi\w*|mand\w*|dej\w*|entreg\w*|recib\w*)\b)"
    r"|\b(?:envi\w*|mand\w*|dej\w*|entreg\w*|recib\w*)\b.{0,20}\b(?:cv|curriculum)\b"
    r"|\b(?:ser|como|soy)\s+(?:docente|profesor\w*|capacitador\w*|ponente)\b"
    r"|\b(?:empleo|trabajo) (?:en|con) (?:ustedes|horus|la empresa)\b"
)


def asks_job(message: str) -> bool:
    return asks_empleo_cv(message) or _JOB_SEEKING_RE.search(normalize(message)) is not None


# Formas cortas y coloquiales de preguntas que el motor ya sabe contestar (13/12/2026). Cada patrón es el mensaje
# completo; «ficha» responde con esa ficha verificada y «pregunta» sigue el flujo con la forma conocida.
_PLAIN_ASKS: tuple[tuple[re.Pattern[str], str, str], ...] = tuple(
    (re.compile(pattern), kind, value) for pattern, kind, value in (
        (r"a donde (?:llamo|escribo)|(?:un |quiero un )?humano(?: por favor| porfa)?", "ficha", "contacto_canales"),
        (r"mapa|(?:ustedes )?estan en cajamarca", "ficha", "ubicacion_sede"),
        (r"tienen pagina de face(?:book)?", "ficha", "redes_sociales"),
        (r"(?:son|es) un instituto|info (?:de|sobre) horus", "ficha", "empresa_descripcion"),
        (r"hacia donde quiere llegar la empresa", "ficha", "empresa_mision_vision"),
        (r"con que instituciones trabajan", "ficha", "convenios_resumen"),
        (r"como (?:hago|solicito) un convenio con ustedes", "ficha", "convenios_propuesta_inhouse"),
        (r"como recupero mi (?:diploma|certificado)", "ficha", "faq_certificado_perdido"),
        (r"en cuanto tiempo responden un reclamo|quiero poner una denuncia(?: por mal servicio)?", "ficha",
         "libro_reclamaciones"),
        (r"quiero dejar una sugerencia", "ficha", "encuestas_satisfaccion"),
        (r"me dan constancia(?: al terminar)?", "ficha", "cursos_certificados"),
        (r"dan cursos para empresas|(?:y )?para grupos", "ficha", "capacitaciones_empresariales"),
        (r"(?:quiero )?un curso solo para mi", "ficha", "formacion_personalizada"),
        (r"como hago para entrar al curso", "pregunta", ENROLLMENT_QUERY),
        (r"reservan vacante sin pagar", "pregunta", "¿Puedo reservar mi cupo y pagar después?"),
        (r"(?:el )?certificado cuesta aparte", "pregunta", "¿Cuánto cuesta?"),
        (r"si repruebo que pasa", "pregunta", "¿Cuál es la nota mínima?"),
        (r"necesito tener secundaria|piden experiencia(?: previa)?", "pregunta", "¿Cuáles son los requisitos?"),
        (r"proximos inicios|fechas? de inicio", "pregunta", "¿Cuándo empiezan los cursos?"),
        (r"(?:algo )?de (?:computacion|computadoras)|algo de computadoras", "pregunta", "¿Qué cursos tienen?"),
        (r"trabajo de dia,? que curso puedo llevar de noche", "pregunta", "¿Hay cursos en la noche?"),
        (r"(?:y )?(?:en )?que parte de cajamarca(?: estan)?", "ficha", "ubicacion_sede"),
        (r"(?:tienen|hay|cual es) (?:un |el |su )?(?:fono|telefono|celular)", "ficha", "contacto_canales"),
        (r"(?:hay cursitos|cursitos(?: hay)?|muestra(?:me)? todo lo que (?:dictan|ensenan)|que temas (?:ensenan|dictan))",
         "pregunta", "¿Qué cursos tienen?"),
        (r"(?:al final )?(?:me )?dan algo que (?:me )?acredite", "ficha", "cursos_certificados"),
        (r"(?:los )?(?:profesores|docentes) son titulados|quien (?:lo |los )?dictan?", "ficha", "empresa_equipo"),
        (r"(?:hay |tienen )?horario (?:de (?:la )?|en la )?(?:noche|nocturno)", "pregunta",
         "¿Hay cursos en la noche?"),
        # Segunda revisión de las respuestas que quedaban mal (13/12/2026). Siguen siendo mensajes completos.
        (r"(?:soy secretaria y )?quiero ser mas rapid[ao] con (?:los )?documentos|busco algo de computacion para (?:la )?oficina"
         r"|ofimatica para principiantes(?: tienen| hay)?|curso para usar (?:bien )?la computadora en la oficina"
         r"", "pregunta", "Quiero aprender ofimática"),
        (r"(?:(?:tengo \d+ anos y )?quiero actualizarme(?:,? que me recomiendan)?|quiero emprender,? que curso me ayuda"
         r"|quiero aprovechar mis vacaciones estudiando|que me conviene si trabajo todo el dia"
         r"|que curso tiene mas salida laboral|no se cual(?: elegir| llevar)?)", "pregunta", "¿Qué curso me recomiendan?"),
        (r"que estan dictando|(?:tienen )?mas cursos aparte de es[eo]s|solo tienen \d+ cursos|q(?:ue)? tienen"
         r"|entonces que hay|tienen otra cosa", "pregunta", "¿Qué cursos tienen?"),
        (r"son confiables", "ficha", "empresa_ruc_formalidad"),
        (r"monto", "pregunta", "¿Cuánto cuesta?"),
        (r"apuntame|formulario de (?:registro|inscripcion)|(?:dnd|donde) me anoto|todavia puedo entrar",
         "pregunta", ENROLLMENT_QUERY),
        (r"wh?ats?a?pp?|escribanme(?: por favor| porfa)?|atencion al cliente|necesito ayuda de una persona"
         r"|donde pregunto(?: entonces)?", "ficha", "contacto_canales"),
        (r"el (?:diploma|certificado) viene con (?:las )?horas", "ficha", "cursos_certificados"),
        (r"(?:a )?donde deposito", "ficha", "faq_medios_pago"),
        (r"a nombre de mi empresa", "ficha", "faq_comprobantes"),
        (r"si escribo de noche (?:me )?responden", "ficha", "horario_atencion"),
        (r"quiero trabajar (?:ahi|alli|con ustedes)", "pregunta", "quiero trabajar en horus"),
        (r"(?:quiero )?algo corto", "pregunta", "¿Cuál es el más corto?"),
    )
)


def plain_ask(plain: str) -> tuple[str, str] | None:
    """``plain``: mensaje normalizado sin signos en los extremos."""
    return next(((kind, value) for pattern, kind, value in _PLAIN_ASKS if pattern.fullmatch(plain)), None)


def asks_advisory_details(message: str) -> bool:
    return _ADVISORY_DETAILS_RE.search(normalize(message)) is not None


def asks_satisfaction_survey(message: str) -> bool:
    return _SATISFACTION_SURVEY_RE.search(normalize(message)) is not None


def asks_study_materials(message: str) -> bool:
    return _STUDY_MATERIALS_RE.search(normalize(message)) is not None


def asks_eval_grade_attendance(message: str) -> bool:
    norm = normalize(message)
    if re.search(r"\b(?:grabad[oa]s?|asincronic[oa]s?)\b", norm):
        return False
    return _EVAL_GRADE_ATTENDANCE_RE.search(norm) is not None


def asks_enrollment_changes(message: str) -> bool:
    return _ENROLLMENT_CHANGES_RE.search(normalize(message)) is not None


def asks_privacy_spam(message: str) -> bool:
    return _PRIVACY_SPAM_RE.search(normalize(message)) is not None


def asks_queja_vs_reclamo(message: str) -> bool:
    return _QUEJA_VS_RECLAMO_RE.search(normalize(message)) is not None


def asks_horus_cancels_course(message: str) -> bool:
    return _HORUS_CANCELS_COURSE_RE.search(normalize(message)) is not None


def asks_city_or_parking(message: str) -> bool:
    return _CITY_OR_PARKING_RE.search(normalize(message)) is not None
