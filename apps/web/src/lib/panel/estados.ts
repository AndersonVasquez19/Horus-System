/**
 * Registro único de estados de dominio del panel: etiqueta visible y tono semántico.
 *
 * Es la única fuente de textos y colores de estado. Los componentes no declaran mapas propios: llaman a
 * `estado(dominio, valor)` y pintan el tono con `StatusBadge`. Un valor desconocido se muestra tal cual en tono neutro.
 */

/** Tonos semánticos: se resuelven a tokens `--color-<tono>-*` en `styles/panel.css`. */
export type Tono = 'exito' | 'aviso' | 'peligro' | 'info' | 'progreso' | 'neutro';

export interface Estado {
  texto: string;
  tono: Tono;
}

const e = (texto: string, tono: Tono): Estado => ({ texto, tono });

export const ESTADOS = {
  matricula: {
    pendiente: e('Pendiente', 'aviso'),
    pagada: e('Pagada', 'exito'),
    anulada: e('Anulada', 'peligro'),
  },
  /** Estado de la obligación de pago. «Pagado» es el cobro; «Pagada», la matrícula. */
  cobro: {
    pendiente: e('Pendiente', 'aviso'),
    parcial: e('Parcial', 'info'),
    pagada: e('Pagado', 'exito'),
    anulada: e('Cobro anulado', 'peligro'),
    sin_obligacion: e('Sin cobro', 'neutro'),
  },
  transaccion: {
    pendiente: e('Por confirmar', 'aviso'),
    confirmada: e('Confirmado', 'exito'),
    rechazada: e('Rechazado', 'peligro'),
  },
  certificado: {
    emitido: e('Emitido', 'exito'),
    anulado: e('Anulado', 'peligro'),
  },
  convocatoria: {
    borrador: e('Borrador', 'neutro'),
    abierta: e('Abierta', 'exito'),
    en_curso: e('En curso', 'progreso'),
    cerrada: e('Cerrada', 'neutro'),
    cancelada: e('Cancelada', 'peligro'),
  },
  curso: {
    activo: e('Activo', 'exito'),
    inactivo: e('Inactivo', 'aviso'),
    archivado: e('Eliminado', 'neutro'),
  },
  /** Lo que la web pública muestra hoy de un curso (el motivo viene de Laravel, `motivo_oculta`). */
  publicacionWeb: {
    visible: e('Visible en la web', 'exito'),
    programada: e('Programada', 'info'),
    vencida: e('Vigencia vencida', 'aviso'),
    no_publicada: e('No publicada', 'neutro'),
    curso_inactivo: e('Oculta · curso inactivo', 'aviso'),
    curso_eliminado: e('Oculta · curso eliminado', 'neutro'),
    autor_sin_permiso: e('Oculta · falta autorización', 'peligro'),
    catalogo_apagado: e('Oculta · catálogo apagado', 'aviso'),
  },
  publicacion: {
    sin_ficha: e('Sin ficha', 'neutro'),
    borrador: e('Borrador', 'aviso'),
    publicada: e('Publicada', 'exito'),
    retirada: e('Retirada', 'neutro'),
    caducada: e('Caducada', 'peligro'),
    programada: e('Programada', 'info'),
  },
  estudiante: {
    activo: e('Activo', 'exito'),
    inactivo: e('Inactivo', 'aviso'),
  },
  usuario: {
    activo: e('Activo', 'exito'),
    suspendido: e('Suspendido', 'aviso'),
    baja: e('Dado de baja', 'neutro'),
  },
  rolTipo: {
    principal: e('Principal', 'info'),
    base: e('Base', 'neutro'),
    personalizado: e('Personalizado', 'progreso'),
  },
  aprobacion: {
    pendiente: e('Pendiente', 'aviso'),
    aprobado: e('Aprobada', 'exito'),
    rechazado: e('Rechazada', 'peligro'),
  },
  reclamacion: {
    abierto: e('Abierto', 'aviso'),
    respondido: e('Respondido', 'exito'),
    concluido_por_acuerdo: e('Concluido por acuerdo', 'info'),
  },
  /** Tipo de hoja del Libro de Reclamaciones. */
  reclamacionTipo: {
    reclamo: e('Reclamo', 'peligro'),
    queja: e('Queja', 'aviso'),
  },
  notificacion: {
    success: e('Éxito', 'exito'),
    warning: e('Aviso', 'aviso'),
    danger: e('Alerta', 'peligro'),
    reclamacion: e('Reclamación', 'info'),
    reclamacion_plazo: e('Plazo de reclamación', 'aviso'),
    reclamacion_rebote: e('Correo rebotado', 'peligro'),
    contacto: e('Contacto', 'info'),
    recordatorio_cuota: e('Recordatorio de cuota', 'aviso'),
    recordatorio_mora: e('Cuotas vencidas', 'peligro'),
    recordatorio_espera: e('Lista de espera', 'info'),
    recordatorio_contacto: e('Recordatorio de contacto', 'aviso'),
  },
  salud: {
    ok: e('En orden', 'exito'),
    info: e('Informativo', 'neutro'),
    alerta: e('Atención', 'aviso'),
    error: e('Falla', 'peligro'),
  },
} as const satisfies Record<string, Record<string, Estado>>;

export type DominioEstado = keyof typeof ESTADOS;
export type ValorEstado<D extends DominioEstado> = keyof (typeof ESTADOS)[D] & string;

/** Etiqueta y tono de un estado. Un valor vacío se muestra como «—»; uno desconocido, tal cual y en tono neutro. */
export function estado(dominio: DominioEstado, valor: string | null | undefined): Estado {
  if (!valor) return e('—', 'neutro');
  const mapa = ESTADOS[dominio] as Record<string, Estado>;
  return mapa[valor] ?? e(valor, 'neutro');
}

/** Opciones `{valor: etiqueta}` de un dominio, para selectores de filtro. */
export function opcionesEstado<D extends DominioEstado>(dominio: D, excluir: readonly string[] = []): Record<string, string> {
  const mapa = ESTADOS[dominio] as Record<string, Estado>;
  return Object.fromEntries(Object.entries(mapa).filter(([valor]) => !excluir.includes(valor)).map(([valor, { texto }]) => [valor, texto]));
}
