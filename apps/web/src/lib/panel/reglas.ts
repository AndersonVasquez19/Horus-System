/**
 * Constantes de negocio y de interfaz del panel: única fuente para límites, umbrales y listas fijas que antes estaban
 * repetidas en los componentes. Laravel sigue siendo la autoridad: estas reglas solo adelantan la validación en el
 * navegador. Si la API entrega el dato (métodos de pago, código del libro), se usa el de la API y estas son el respaldo.
 */

/** Rango de fechas aceptado en formularios (matrículas, pagos, convocatorias, reclamaciones). */
export const FECHA_MINIMA = '2020-01-01';
export const FECHA_MAXIMA = '2035-12-31';

/** Tamaños de página de los listados. El primero es el predeterminado. */
export const TAMANOS_PAGINA = ['20', '50', '100'] as const;

/** Espera antes de aplicar una búsqueda mientras se escribe. */
export const ESPERA_BUSQUEDA_MS = 380;

/** Métodos de pago cuya captura del comprobante es obligatoria. */
export const METODOS_CAPTURA_OBLIGATORIA: ReadonlySet<string> = new Set(['yape', 'plin']);

export function requiereCaptura(metodo: string): boolean {
  return METODOS_CAPTURA_OBLIGATORIA.has(metodo.trim().toLowerCase());
}

/** Métodos de pago de respaldo mientras la API no responde con los suyos. */
export const METODOS_PAGO_RESPALDO: readonly { codigo: string; nombre: string }[] = [
  { codigo: 'yape', nombre: 'Yape' },
  { codigo: 'plin', nombre: 'Plin' },
  { codigo: 'efectivo', nombre: 'Efectivo' },
  { codigo: 'transferencia', nombre: 'Transferencia bancaria' },
  { codigo: 'deposito', nombre: 'Depósito bancario' },
];

/** Longitudes de texto libre, por uso (mínimo y máximo, en caracteres, tras recortar espacios). */
export const LONGITUD = {
  /** Motivo de anulación o corrección de una matrícula. */
  motivoMatricula: { min: 3, max: 200 },
  /** Motivo de rechazo, reverso o anulación de un pago. */
  motivoPago: { min: 10, max: 200 },
  /** Observación del cierre de caja cuando hay diferencia. */
  observacionCaja: { min: 5, max: 500 },
  /** Motivo de anulación de un certificado. */
  motivoCertificado: { min: 5, max: 300 },
  /** Motivo de resolución de una aprobación. */
  motivoAprobacion: { min: 3, max: 1000 },
  /** Título de una solicitud de aprobación. */
  tituloAprobacion: { min: 3, max: 255 },
  /** Referencia de un pago (código de operación); se usa para detectar duplicados desde 3 caracteres. */
  referenciaPago: { min: 3, max: 80 },
} as const;

/** Días de suspensión de una cuenta. */
export const SUSPENSION_DIAS = { min: 1, max: 3650 } as const;

/** Tamaño máximo de los archivos de importación (estudiantes, matrícula masiva). */
export const IMPORTACION_MAX_BYTES = 1024 * 1024;

/** Una reclamación «por vencer» es la que vence en este número de días o menos. */
export const RECLAMACION_DIAS_POR_VENCER = 3;

/** Satisfacción del asistente por debajo de este porcentaje se marca como alerta en el tablero. */
export const ASISTENTE_SATISFACCION_MINIMA_PCT = 60;

/**
 * Permisos que el rol `admin` nunca pierde (espejo de `AdminProtection::CRITICAL_PERMISSIONS` en Laravel, que es quien
 * lo impone). La interfaz solo los muestra bloqueados.
 */
export const PERMISOS_CRITICOS_ADMIN: readonly string[] = ['usuarios.ver', 'usuarios.editar', 'usuarios.asignar-roles', 'roles.ver', 'roles.editar'];

/** Rol que conserva siempre la administración del sistema. */
export const ROL_ADMIN = 'admin';

/** Tablero: una convocatoria con al menos este porcentaje de cupos ocupados se muestra como «casi llena». */
export const CUPOS_CASI_LLENOS_PCT = 80;

/** Tablero: por debajo de este porcentaje de alumnos satisfechos, la tarjeta de satisfacción se marca como alerta. */
export const SATISFACCION_ALERTA_PCT = 60;

/** Cupos máximos de una convocatoria (espejo de `academico.cupos_maximos` en Laravel, que es quien lo impone). */
export const CUPOS_MAXIMOS_CONVOCATORIA = 10;
