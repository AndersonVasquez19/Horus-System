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
