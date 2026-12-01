"""Formato de la base de conocimiento autorizada (data/knowledge.json)."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Status = Literal["verified", "provisional", "unavailable"]
Category = Literal[
    "empresa", "contacto", "servicio", "formacion", "asesoramiento", "convenio", "faq", "politica"
]
Kind = Literal[
    "info",
    "service",
    "training_program",
    "course_modality",
    "advisory",
    "agreement",
    "faq",
    "policy",
    "course",
]
Topic = Literal[
    "empresa",
    "contacto",
    "ubicacion",
    "horario",
    "redes_sociales",
    "tecnologia",
    "camaras",
    "seguridad",
    "redes",
    "cableado",
    "wifi",
    "soporte",
    "mantenimiento",
    "computadoras",
    "software",
    "ofimatica",
    "formacion",
    "cursos",
    "capacitacion",
    "certificacion",
    "modalidades",
    "empresas",
    "enfermeria",
    "administracion",
    "economia",
    "tesis",
    "investigacion",
    "finanzas",
    "liderazgo",
    "legal",
    "pagos",
    "comprobantes",
    "pedidos",
    "devoluciones",
    "reclamos",
    "evaluaciones",
    "practicas",
    "precios",
    "cupos",
    "fechas",
    "requisitos",
    "promociones",
    "matricula",
]
Level = Literal["principiante", "intermedio", "avanzado"]
ModalityName = Literal["presencial", "semipresencial", "virtual", "online"]
AudienceName = Literal["persona", "empresa"]


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["web_publica", "chatbot_php", "prueba_ficticia", "catalogo_laravel"]
    url_path: str | None = Field(default=None, pattern=r"^/[a-z0-9\-/#]*$")
    file: str = Field(min_length=3, description="Archivo del repositorio donde se comprobó el dato.")
    checked_on: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


class PublicAgreementCard(BaseModel):
    """Presentación del convenio; nombre y descripción proceden del mismo registro del asistente."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: str = Field(pattern=r"^[a-z0-9-]{3,40}$")
    siglas: str = Field(min_length=2, max_length=40)
    vigencia: str = Field(min_length=3, max_length=60)
    imagen: str | None = Field(default=None, pattern=r"^assets/images/[a-z0-9/.-]+$")
    posicion: str | None = Field(default=None, max_length=40)
    logo: str = Field(pattern=r"^assets/images/[a-z0-9/.-]+$")


class PublicSocialLink(BaseModel):
    """Enlace social público de un integrante del equipo (/quienes-somos)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    tipo: Literal["facebook", "whatsapp"]
    etiqueta: str = Field(min_length=2, max_length=30)
    url: str = Field(pattern=r"^https://(?:www\.facebook\.com|web\.facebook\.com|wa\.me)/[A-Za-z0-9./_%?=&-]+$")


class PublicMemberCard(BaseModel):
    """Tarjeta pública de un integrante del equipo (/quienes-somos)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: str = Field(pattern=r"^[a-z0-9-]{3,40}$")
    nombre: str = Field(min_length=3, max_length=80)
    cargo: str = Field(min_length=3, max_length=80)
    descripcion: str = Field(min_length=10, max_length=500)
    foto: str = Field(pattern=r"^/images/somos/[A-Za-z0-9._-]+$")
    redes: list[PublicSocialLink] = Field(min_length=1, max_length=4)


class KnowledgeRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: str = Field(pattern=r"^[a-z0-9_]{3,64}$")
    category: Category
    kind: Kind
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=1500)
    answer: str = Field(min_length=10, max_length=1500, description="Texto que el motor puede mostrar.")
    detail_answer: str | None = Field(default=None, min_length=10, max_length=1500)
    general_information: str | None = Field(default=None, min_length=10, max_length=600)
    public_card: PublicAgreementCard | None = None
    public_members: list[PublicMemberCard] = Field(default_factory=list, max_length=10)
    status: Status
    source: Source
    keywords: list[str] = Field(min_length=1)
    examples: list[str] = Field(default_factory=list, description="Formulaciones para la búsqueda.")
    topics: list[Topic] = Field(default_factory=list)
    related: list[str] = Field(default_factory=list)
    audience: list[AudienceName] = Field(default_factory=list)
    modalities: list[ModalityName] = Field(default_factory=list)
    levels: list[Level] = Field(default_factory=list, description="Vacío = nivel no publicado.")
    recommendable: bool = False
    notes: str | None = None
    # Atributos opcionales. Hoy solo los rellena un catálogo autorizado (ver schemas/catalog.py).
    requirements: list[str] = Field(default_factory=list, max_length=10)
    duration: str | None = Field(default=None, max_length=200)
    schedule: str | None = Field(default=None, max_length=200)
    start_text: str | None = Field(default=None, max_length=60, description="Fecha de inicio en palabras (catálogo).")
    start_date: date | None = Field(default=None, description="Fecha de inicio ISO (catálogo) para ordenar.")
    valid_until_text: str | None = Field(default=None, max_length=60, description="Fin de vigencia de la ficha en palabras.")
    valid_until: date | None = Field(default=None, description="Fin de vigencia ISO de la ficha (catálogo).")
    syllabus: str | None = Field(default=None, max_length=1500, description="Temario limpio publicado (catálogo).")
    certification: str | None = Field(default=None, max_length=200)
    public_price: str | None = Field(
        default=None, max_length=300, description="Solo precio público autorizado."
    )
    updated_at: str | None = None
    stable_id: str | None = Field(default=None, description="Identificador estable de origen (catálogo).")
    superseded_by_catalog: list[str] = Field(
        default_factory=list,
        description="Tipos de ítem del catálogo que, si existen vigentes, reemplazan este registro.",
    )

    @model_validator(mode="after")
    def _consistency(self) -> KnowledgeRecord:
        if self.public_card is not None and (self.category != "convenio" or self.kind != "agreement"):
            raise ValueError("Solo un convenio puede aportar una tarjeta pública.")
        if self.public_members and (self.category != "empresa" or self.kind != "info"):
            raise ValueError("Solo una ficha informativa de empresa puede aportar tarjetas de miembros.")
        if self.recommendable and self.status != "verified":
            raise ValueError(f"{self.id}: solo un registro verificado puede ser recomendable.")
        if self.recommendable and not self.topics:
            raise ValueError(f"{self.id}: un registro recomendable necesita temas (topics).")
        if any(not k.strip() for k in self.keywords):
            raise ValueError(f"{self.id}: palabras clave vacías.")
        return self


class KnowledgeFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: str = Field(min_length=1)
    description: str
    public_contact: dict[str, str]
    records: list[KnowledgeRecord] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_and_related(self) -> KnowledgeFile:
        ids = [r.id for r in self.records]
        duplicates = {i for i in ids if ids.count(i) > 1}
        if duplicates:
            raise ValueError(f"Identificadores duplicados: {sorted(duplicates)}")
        known = set(ids)
        for record in self.records:
            missing = [r for r in record.related if r not in known]
            if missing:
                raise ValueError(f"{record.id}: relaciones inexistentes {missing}")
        return self
