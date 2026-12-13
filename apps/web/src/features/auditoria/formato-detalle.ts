import type { Tono } from '@/lib/panel/estados';
import { fecha, moneda, numero } from '@/lib/panel/formato';

export interface ItemDetalleAuditoria {
  etiqueta: string;
  valor: string;
}

const CLAVES_IGNORADAS = new Set(['revision', 'efecto cupo', 'esquema']);
const CLAVES_SOLO_SI = new Set(['con excepcion', 'reenvio', 'reemplazo']);

const ETIQUETAS_CLAVE: Record<string, string> = {
  codigo: 'Código',
  matricula: 'Matrícula',
  'matricula id': 'Matrícula',
  estudiante: 'Estudiante',
  'estudiante id': 'Estudiante',
  curso: 'Curso',
  'curso id': 'Curso',
  convocatoria: 'Convocatoria',
  'convocatoria id': 'Convocatoria',
  obligacion: 'Cobro',
  'obligacion id': 'Cobro',
  'fecha matricula': 'Fecha de matrícula',
  'fecha pago': 'Fecha de pago',
  fecha: 'Fecha',
  monto: 'Monto',
  'monto total': 'Monto total',
  'monto pagado': 'Monto pagado',
  plan: 'Plan',
  cuotas: 'Cuotas',
  'datos modificados': 'Campos editados',
  'con excepcion': 'Con excepción',
  reenvio: 'Reenvío',
  estado: 'Estado',
  motivo: 'Motivo',
  archivo: 'Archivo',
  registros: 'Registros',
};

const CLAVES_MONEDA = new Set(['monto', 'monto total', 'monto pagado']);
const CLAVES_ID = new Set(['matricula', 'matricula id', 'estudiante', 'estudiante id', 'curso', 'curso id', 'convocatoria', 'convocatoria id', 'obligacion', 'obligacion id']);

const PRIORIDAD: Record<string, number> = {
  Código: 1,
  Monto: 2,
  'Monto total': 3,
  'Monto pagado': 4,
  Estado: 5,
  Plan: 6,
  Cuotas: 7,
  Motivo: 8,
  'Campos editados': 9,
  Matrícula: 10,
  Estudiante: 11,
  Curso: 12,
  Convocatoria: 13,
  Cobro: 14,
  'Fecha de matrícula': 15,
};

function normalizarClave(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('_', ' ');
}

function formatearValor(claveNorm: string, valorCrudo: string): string {
  const limpio = valorCrudo.trim();
  if (CLAVES_MONEDA.has(claveNorm) && /^\d+(?:\.\d{1,2})?$/.test(limpio)) {
    return moneda(limpio);
  }
  if (CLAVES_ID.has(claveNorm) && /^\d+$/.test(limpio)) {
    return `#${limpio}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    return fecha(limpio);
  }
  if (claveNorm === 'plan') {
    if (limpio.toLowerCase() === 'completo') return 'Completo';
    if (limpio.toLowerCase() === 'fraccionado') return 'Fraccionado';
  }
  if (claveNorm === 'cuotas' && /^\d+$/.test(limpio)) {
    const n = Number(limpio);
    return n === 1 ? '1 cuota' : `${numero(n)} cuotas`;
  }
  return limpio;
}

/**
 * Transforma las frases crudas de `r.resumen` (enviadas por `PresentadorAuditoria`) en pares etiqueta/valor
 * en español limpio, descartando ruido técnico interno (`Revision`, `sin dato`, `Efecto cupo`, banderas en `No`).
 */
export function formatearDetalleAuditoria(resumen: readonly string[]): ItemDetalleAuditoria[] {
  const items: ItemDetalleAuditoria[] = [];

  for (const linea of resumen) {
    const texto = linea.trim();
    if (!texto) continue;

    const indice = texto.indexOf(':');
    if (indice < 0) {
      items.push({ etiqueta: 'Detalle', valor: texto });
      continue;
    }

    const claveRaw = texto.slice(0, indice).trim();
    const valorRaw = texto.slice(indice + 1).trim();
    const claveNorm = normalizarClave(claveRaw);
    const valorLower = valorRaw.toLowerCase();

    if (!valorRaw || valorLower === 'sin dato') continue;
    if (CLAVES_IGNORADAS.has(claveNorm)) continue;
    if (CLAVES_SOLO_SI.has(claveNorm) && (valorLower === 'no' || valorLower === 'false')) continue;

    const etiqueta = ETIQUETAS_CLAVE[claveNorm] ?? claveRaw;
    const valor = formatearValor(claveNorm, valorRaw);
    items.push({ etiqueta, valor });
  }

  return items.sort((a, b) => (PRIORIDAD[a.etiqueta] ?? 50) - (PRIORIDAD[b.etiqueta] ?? 50));
}

/** Devuelve el tono semántico acorde al tipo de evento para distinguir altas, cambios, consultas y alertas. */
export function tonoAccion(accion: string): Tono {
  if (
    accion === 'login_failed' ||
    accion === 'acceso_denegado' ||
    accion === 'correo_fallido' ||
    accion === 'user_suspended' ||
    accion === 'respaldo_copia_rechazada' ||
    /_(anulada|anulado|eliminada|eliminado|eliminated|deleted|rechazada|rechazado)$/.test(accion)
  ) {
    return 'peligro';
  }
  if (
    /_(creada|creado|created|emitido|confirmado|publicado|restaurada|restaurado|restored|aprobada|respondida|atendido|granted_local)$/.test(accion)
  ) {
    return 'exito';
  }
  if (
    /_(actualizada|actualizado|updated|modificado|modificada|reversado|despublicado|deactivated|cerrada|reabierta|reabierto|cambiado)$/.test(accion) ||
    accion === 'horario_modificado'
  ) {
    return 'aviso';
  }
  if (
    accion === 'login' ||
    accion === 'logout' ||
    /_(consultada|consultado|exportada|exportado|exported|descargada|descargado|enviado|solicitado|pdf|generated)$/.test(accion)
  ) {
    return 'info';
  }
  return 'neutro';
}

/** Indica si el registro corresponde a una consulta de solo lectura o sesión (sin modificación de datos). */
export function esLectura(accion: string): boolean {
  return accion === 'login' || accion === 'logout' || /_(consultada|consultado)$/.test(accion);
}
