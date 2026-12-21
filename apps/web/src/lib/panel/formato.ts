/** Formatos y etiquetas de presentación del panel (es-PE). Sin lógica de negocio. */

const FECHA = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Lima' });
const MONEDA = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const NUMERO = new Intl.NumberFormat('es-PE');

export function fecha(valor: string | null | undefined): string {
  if (!valor) return '—';
  // Una fecha sin hora (AAAA-MM-DD) se interpreta en Lima, no en UTC.
  const instante = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00-05:00`) : new Date(valor);
  return Number.isNaN(instante.getTime()) ? '—' : FECHA.format(instante);
}

const DIA_LIMA = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Lima' });

/** Hoy en Lima como AAAA-MM-DD (el día de negocio, no el del navegador ni el de UTC). */
export function hoyLima(ahora: Date = new Date()): string {
  return DIA_LIMA.format(ahora);
}

/** Suma días a una fecha AAAA-MM-DD sin pasar por la zona horaria del navegador. */
export function sumarDias(iso: string, dias: number): string {
  const [anio, mes, dia] = iso.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

export function moneda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  const numero = typeof valor === 'number' ? valor : Number.parseFloat(valor);
  return Number.isNaN(numero) ? '—' : MONEDA.format(numero);
}

export function numero(valor: number | null | undefined): string {
  return typeof valor === 'number' ? NUMERO.format(valor) : '—';
}

const FECHA_HORA = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });

/** Fecha y hora en Lima («4 dic 2026, 14:05»). Formatear en el servidor evita diferencias de hidratación. */
export function fechaHora(valor: string | null | undefined): string {
  if (!valor) return '—';
  const instante = new Date(valor);
  return Number.isNaN(instante.getTime()) ? '—' : FECHA_HORA.format(instante);
}

/** Nombres de los meses en minúscula, de enero (índice 0) a diciembre. */
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;

/**
 * Cantidad con su sustantivo en singular o plural: `plural(1, 'matrícula')` → «1 matrícula»; `plural(3, 'sesión',
 * 'sesiones')` → «3 sesiones». Sin plural explícito se añade «s». Reemplaza los textos «matrícula(s)».
 */
export function plural(cantidad: number, singular: string, pluralExplicito?: string): string {
  const palabra = cantidad === 1 ? singular : (pluralExplicito ?? `${singular}s`);
  return `${NUMERO.format(cantidad)} ${palabra}`;
}

/**
 * Importe en céntimos enteros, para comparar y sumar sin errores de coma flotante. Acepta «250», «250.5» o «250,50» (ya
 * normalizado con `normalizarImporte`). Devuelve `NaN` si no es un importe válido de hasta 2 decimales.
 */
export function aCentimos(valor: string | number | null | undefined): number {
  if (valor === null || valor === undefined) return Number.NaN;
  const texto = typeof valor === 'number' ? valor.toFixed(2) : valor.trim().replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(texto)) return Number.NaN;
  const [enteros, decimales = '0'] = texto.split('.');
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2));
}

/** Céntimos a importe en soles con 2 decimales («1250» → «12.50»), para enviar a la API o mostrar con `moneda`. */
export function deCentimos(centimos: number): string {
  return (centimos / 100).toFixed(2);
}

/** `true` si el importe es mayor que cero (reemplaza los `parseFloat(...) > 0` sueltos). */
export function esPositivo(valor: string | number | null | undefined): boolean {
  const centimos = aCentimos(valor);
  return Number.isFinite(centimos) && centimos > 0;
}

/**
 * Estado de cobro de una matrícula (obligación de pago). Única fuente de textos y colores para todas las pantallas:
 * «Pagado» es el cobro; «Pagada» queda solo para el estado de la matrícula.
 */
export const COBRO = {
  pendiente: { texto: 'Pendiente', color: 'ambar' },
  parcial: { texto: 'Parcial', color: 'azul' },
  pagada: { texto: 'Pagado', color: 'verde' },
  anulada: { texto: 'Cobro anulado', color: 'rojo' },
  sin_obligacion: { texto: 'Sin cobro', color: 'gris' },
} as const satisfies Record<string, { texto: string; color: 'verde' | 'ambar' | 'rojo' | 'azul' | 'gris' }>;

export type EstadoCobroClave = keyof typeof COBRO;

/** Texto y color de un estado de cobro; si llega uno desconocido, se muestra tal cual en gris. */
export function cobro(estado: string | null | undefined): { texto: string; color: 'verde' | 'ambar' | 'rojo' | 'azul' | 'gris' } {
  if (estado && estado in COBRO) return COBRO[estado as EstadoCobroClave];
  return { texto: estado ?? '—', color: 'gris' };
}

/** Opciones de estado de cobro para selectores (sin «sin cobro»). */
export const OPCIONES_COBRO: Record<string, string> = {
  pendiente: COBRO.pendiente.texto,
  parcial: COBRO.parcial.texto,
  pagada: COBRO.pagada.texto,
  anulada: COBRO.anulada.texto,
};

export const ETIQUETAS = {
  estadoCurso: { activo: 'Activo', inactivo: 'Inactivo', archivado: 'Eliminado' },
  modalidad: { presencial: 'Presencial', semipresencial: 'Semipresencial', virtual: 'Virtual', hibrido: 'Híbrido' },
  categoria: { tecnologia: 'Tecnología', educacion: 'Educación', salud: 'Salud', gestion: 'Gestión', otros: 'Otros' },
  estadoMatricula: { pendiente: 'Pendiente', pagada: 'Pagada', anulada: 'Anulada' },
  estadoEstudiante: { activo: 'Activo', inactivo: 'Inactivo' },
  accionMatricula: {
    matricula_creada: 'Matrícula registrada',
    matricula_actualizada: 'Matrícula modificada',
    matricula_estado_derivado: 'Estado actualizado por pago',
    matricula_anulada: 'Matrícula anulada',
    matricula_eliminada: 'Matrícula eliminada',
    matricula_restaurada: 'Matrícula restaurada',
    matricula_correo_enviado: 'Bienvenida enviada por correo',
    matricula_correo_fallido: 'No se pudo enviar la bienvenida por correo',
  },
  accionEstudiante: {
    estudiante_creado: 'Estudiante registrado',
    estudiante_actualizado: 'Datos modificados',
    estudiante_eliminado: 'Estudiante eliminado',
    certificado_eliminado: 'Certificado eliminado',
    estudiante_restaurado: 'Estudiante restaurado',
  },
  campoEstudiante: {
    dni: 'DNI',
    nombres: 'nombres',
    apellidos: 'apellidos',
    email: 'correo',
    telefono: 'teléfono',
    fecha_nacimiento: 'nacimiento',
    direccion: 'dirección',
    estado: 'estado',
  },
  accionCurso: {
    curso_creado: 'Curso registrado',
    curso_actualizado: 'Datos modificados',
    curso_archivado: 'Curso eliminado',
    curso_restaurado: 'Curso restaurado',
    curso_publicado: 'Ficha pública autorizada',
    curso_despublicado: 'Ficha pública retirada',
    curso_publicacion_borrador: 'Ficha pública guardada como borrador',
    curso_publicacion_imagen_actualizada: 'Imagen de ficha pública actualizada',
    curso_publicacion_imagen_eliminada: 'Imagen de ficha pública eliminada',
  },
  campoCurso: {
    codigo: 'código',
    nombre: 'nombre',
    descripcion: 'descripción',
    categoria: 'categoría',
    duracion_horas: 'duración',
    precio: 'precio',
    modalidad: 'modalidad',
    horario: 'horario',
    cupos_maximos: 'cupos',
    cupos_disponibles: 'cupos disponibles',
    estado: 'estado',
    enlace_grupo_whatsapp: 'grupo de WhatsApp',
  },
  efectoCupo: { ocupa: 'Ocupó un cupo', libera: 'Liberó un cupo', traslada: 'Trasladó el cupo', ninguno: 'Sin efecto en cupos' },
  campoMatricula: {
    estudiante_id: 'estudiante',
    curso_id: 'curso',
    fecha_matricula: 'fecha',
    estado: 'estado',
    monto_pagado: 'monto',
    observaciones: 'observaciones',
  },
  estadoPublicacion: { sin_ficha: 'Sin ficha', borrador: 'Borrador', publicada: 'Publicada', retirada: 'Retirada' },
  estadoActivo: { activo: 'Activo', inactivo: 'Inactivo' },
  estadoConvocatoria: { borrador: 'Borrador', abierta: 'Abierta', en_curso: 'En curso', cerrada: 'Cerrada', cancelada: 'Cancelada' },
  diaSemana: { '1': 'Lunes', '2': 'Martes', '3': 'Miércoles', '4': 'Jueves', '5': 'Viernes', '6': 'Sábado', '7': 'Domingo' },
  estadoEditorial: {
    sin_ficha: 'Sin ficha',
    borrador: 'Borrador',
    publicada: 'Publicada',
    retirada: 'Retirada',
    caducada: 'Caducada',
    programada: 'Programada',
  },
  rol: { admin: 'Administrador', coordinador: 'Coordinador', secretaria: 'Secretaría' },
} as const;

export function etiqueta<T extends keyof typeof ETIQUETAS>(grupo: T, valor: string | null | undefined): string {
  if (!valor) return '—';
  return (ETIQUETAS[grupo] as Record<string, string>)[valor] ?? valor;
}
