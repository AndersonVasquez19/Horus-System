export type GrupoRespaldo = 'academico' | 'finanzas' | 'atencion' | 'administracion';

export interface SeccionRespaldo {
  clave: string;
  etiqueta: string;
  grupo?: GrupoRespaldo;
  registros?: number;
}

export interface RegistroExportacion {
  id: number;
  fecha_local: string;
  usuario: string;
  tablas: number | null;
}

export interface CopiaBaseDatos {
  nombre: string;
  bytes: number;
  fecha_local: string;
  sha256: string | null;
}

export interface DatosCopias {
  copias: CopiaBaseDatos[];
  programado: boolean;
  retencion_dias: number;
  minimo: number;
}

export type EstadoSalud = 'ok' | 'info' | 'alerta' | 'error';

export interface ResumenSalud {
  estado: EstadoSalud;
  revisado_en: string;
  comprobaciones: { clave: string; etiqueta: string; estado: EstadoSalud; detalle: string }[];
}
