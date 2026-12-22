export type TonoEstado = 'success' | 'warning' | 'danger' | 'info' | 'progress' | 'neutral';

export interface InfoEstado {
  etiqueta: string;
  tono: TonoEstado;
}

const REGISTRO: Record<string, Record<string, InfoEstado>> = {
  general: {
    activo: { etiqueta: 'Activo', tono: 'success' },
    inactivo: { etiqueta: 'Inactivo', tono: 'neutral' },
    suspendido: { etiqueta: 'Suspendido', tono: 'danger' },
  },
  convocatoria: {
    borrador: { etiqueta: 'Borrador', tono: 'neutral' },
    abierta: { etiqueta: 'Abierta', tono: 'info' },
    en_curso: { etiqueta: 'En curso', tono: 'progress' },
    finalizada: { etiqueta: 'Finalizada', tono: 'success' },
    cancelada: { etiqueta: 'Cancelada', tono: 'danger' },
  },
  matricula: {
    pendiente: { etiqueta: 'Pendiente', tono: 'warning' },
    pagada: { etiqueta: 'Pagada', tono: 'success' },
    anulada: { etiqueta: 'Anulada', tono: 'danger' },
  },
  pago: {
    pendiente: { etiqueta: 'Pendiente', tono: 'warning' },
    parcial: { etiqueta: 'Parcial', tono: 'info' },
    pagada: { etiqueta: 'Pagada', tono: 'success' },
    confirmado: { etiqueta: 'Confirmado', tono: 'success' },
    rechazado: { etiqueta: 'Rechazado', tono: 'danger' },
    reversado: { etiqueta: 'Reversado', tono: 'danger' },
    anulada: { etiqueta: 'Anulada', tono: 'danger' },
  },
  certificado: {
    emitido: { etiqueta: 'Emitido', tono: 'success' },
    anulado: { etiqueta: 'Anulado', tono: 'danger' },
  },
  reclamacion: {
    recibida: { etiqueta: 'Recibida', tono: 'info' },
    en_revision: { etiqueta: 'En revisión', tono: 'warning' },
    respondida: { etiqueta: 'Respondida', tono: 'success' },
    cerrada: { etiqueta: 'Cerrada', tono: 'neutral' },
  },
  mensaje: {
    nuevo: { etiqueta: 'Nuevo', tono: 'info' },
    atendido: { etiqueta: 'Atendido', tono: 'success' },
  },
};

export function estado(dominio: keyof typeof REGISTRO | string, valor: string): InfoEstado {
  return REGISTRO[dominio]?.[valor] ?? REGISTRO.general[valor] ?? { etiqueta: valor, tono: 'neutral' };
}

export const CLASES_TONO: Record<TonoEstado, { wrap: string; dot: string }> = {
  success: { wrap: 'bg-success-bg text-success-fg', dot: 'bg-success-solid' },
  warning: { wrap: 'bg-warning-bg text-warning-fg', dot: 'bg-warning-solid' },
  danger: { wrap: 'bg-danger-bg text-danger-fg', dot: 'bg-danger-solid' },
  info: { wrap: 'bg-info-bg text-info-fg', dot: 'bg-info-fg' },
  progress: { wrap: 'bg-progress-bg text-progress-fg', dot: 'bg-progress-fg' },
  neutral: { wrap: 'bg-neutral-bg text-neutral-fg', dot: 'bg-neutral-fg' },
};
