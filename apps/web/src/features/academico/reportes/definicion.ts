/**
 * Reportes académicos sin interfaz: tipos de reporte, cómo viajan los filtros a Laravel y la forma de cada respuesta.
 * Hay tres familias de reporte: matrículas, pagos (`cobranza` en la API) y los tabulares, cuyas columnas describe
 * el propio backend (convocatorias, certificados y estudiantes sin matrícula).
 */
import { estado, opcionesEstado, type DominioEstado } from '@/lib/panel/estados';
import { fecha, moneda } from '@/lib/panel/formato';
import { parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { conConsulta, rutas } from '@/lib/panel/rutas';

export const TIPOS_REPORTE = {
  matriculas: 'Matrículas',
  cobranza: 'Pagos',
  ediciones: 'Convocatorias',
  certificados: 'Certificados',
  estudiantes_sin_matricula: 'Sin matrícula',
} as const;

export type TipoReporte = keyof typeof TIPOS_REPORTE;
export type FamiliaReporte = 'matriculas' | 'cobranza' | 'tabular';

export const familiaDe = (tipo: TipoReporte): FamiliaReporte => (tipo === 'matriculas' || tipo === 'cobranza' ? tipo : 'tabular');

/** Filtros que la página reenvía a Laravel con el mismo nombre. `page` es el lote y viaja como `lote`. */
export const FILTROS_REPORTE = ['tipo', 'busqueda', 'estado', 'curso_id', 'convocatoria', 'desde', 'hasta', 'eliminados'] as const;

/** En la dirección del panel, «cobranza» se llama «pagos» (el nombre antiguo se sigue admitiendo). */
const TIPO_EN_URL: Partial<Record<TipoReporte, string>> = { cobranza: 'pagos' };

/** Qué fecha acotan «Desde» y «Hasta» en cada tipo. */
export const ETIQUETA_FECHA: Record<TipoReporte, string> = {
  matriculas: 'Matrícula',
  cobranza: 'Matrícula',
  ediciones: 'Inicio',
  certificados: 'Emisión',
  estudiantes_sin_matricula: 'Registro',
};

export const MARCADOR_BUSQUEDA: Record<TipoReporte, string> = {
  matriculas: 'Estudiante, DNI, curso o convocatoria',
  cobranza: 'Estudiante, DNI, curso o convocatoria',
  ediciones: 'Código o nombre de la convocatoria',
  certificados: 'Código, estudiante o DNI',
  estudiantes_sin_matricula: 'DNI, nombres o apellidos',
};

/** Dominio de estado de cada tipo (sin estado: estudiantes sin matrícula). */
const DOMINIO_ESTADO: Record<TipoReporte, DominioEstado | null> = {
  matriculas: 'matricula',
  cobranza: 'cobro',
  ediciones: 'convocatoria',
  certificados: 'certificado',
  estudiantes_sin_matricula: null,
};

export function opcionesEstadoDe(tipo: TipoReporte): Record<string, string> | null {
  const dominio = DOMINIO_ESTADO[tipo];
  if (dominio === null) return null;
  // El reporte de pagos filtra por obligaciones con cobro: «sin cobro» no es un estado que se pueda pedir.
  return opcionesEstado(dominio, tipo === 'cobranza' ? ['sin_obligacion'] : []);
}

/** El valor del tipo en la dirección (`pagos`) se traduce al de la API (`cobranza`). */
export function tipoDeUrl(valor: string): TipoReporte {
  if (valor === 'pagos') return 'cobranza';
  return Object.hasOwn(TIPOS_REPORTE, valor) ? (valor as TipoReporte) : 'matriculas';
}

/** Valor del tipo en la dirección: vacío para matrículas, que es el reporte por omisión. */
export const tipoEnUrl = (tipo: TipoReporte): string => (tipo === 'matriculas' ? '' : (TIPO_EN_URL[tipo] ?? tipo));

/** Página del reporte de un tipo, sin filtros. */
export const rutaDeTipo = (tipo: TipoReporte): string => conConsulta(rutas.reportes(), { tipo: tipoEnUrl(tipo) });

/** Filtros aplicados tal como están en la dirección de la página (sin el lote). */
export function filtrosDeLaPagina(parametros: ParametrosUrl): Record<string, string> {
  return Object.fromEntries(FILTROS_REPORTE.map((n) => [n, parametro(parametros, n)] as const).filter(([, v]) => v !== ''));
}

/** Consulta para Laravel: los filtros con el tipo traducido y, si se pide, el lote actual. */
export function consultaReporte(parametros: ParametrosUrl, conLote: boolean): string {
  const salida = new URLSearchParams();
  for (const [nombre, valor] of Object.entries(filtrosDeLaPagina(parametros))) {
    salida.set(nombre, nombre === 'tipo' ? tipoDeUrl(valor) : valor.slice(0, 200));
  }
  const lote = Number.parseInt(parametro(parametros, 'page'), 10);
  if (conLote && Number.isInteger(lote) && lote > 1) salida.set('lote', String(lote));
  const texto = salida.toString();
  return texto === '' ? '' : `?${texto}`;
}

export interface FilaMatriculas {
  id: number;
  estudiante: string | null;
  curso: { codigo: string; nombre: string } | null;
  fecha: string;
  estado: string;
  monto_pagado: string | null;
}

export interface FilaCobranza {
  id: number;
  obligacion: string;
  estudiante: string | null;
  dni: string | null;
  curso: { codigo: string; nombre: string } | null;
  concepto: string;
  total: string;
  pagado: string;
  saldo: string;
  estado: string;
}

export interface ColumnaTabular {
  titulo: string;
  formato: 'texto' | 'numero' | 'fecha' | 'moneda' | 'estado_edicion' | 'estado_certificado';
}

export interface FilaTabular {
  clave: string;
  enlace: string | null;
  celdas: (string | number | null)[];
}

export interface DatoResumen {
  etiqueta: string;
  valor: string;
}

export interface MetaReporte {
  lote: number;
  lotes: number;
  tamano_lote: number;
  total: number;
  filtros: Record<string, string | boolean>;
  cursos?: { id: number; codigo: string; nombre: string }[];
  convocatorias?: { identificador: string; codigo: string; nombre: string | null }[];
  tipos?: TipoReporte[];
  /** `false` si el rol no ve montos (sin `pagos.ver`). */
  montos?: boolean;
}

/** Respuesta de `GET academico/reportes`, ya separada por familia. */
export type Reporte =
  | { familia: 'matriculas'; filas: FilaMatriculas[]; resumen: Record<string, unknown>; meta: MetaReporte }
  | { familia: 'cobranza'; filas: FilaCobranza[]; resumen: Record<string, unknown>; meta: MetaReporte }
  | { familia: 'tabular'; filas: FilaTabular[]; columnas: ColumnaTabular[]; resumen: DatoResumen[]; meta: MetaReporte };

export interface RespuestaReporte {
  data: unknown[];
  columnas?: ColumnaTabular[];
  resumen: unknown;
  meta: MetaReporte;
}

/** Único lugar con conversiones de tipo: la respuesta de Laravel cambia de forma según la familia del reporte. */
export function interpretarReporte(tipo: TipoReporte, respuesta: RespuestaReporte): Reporte {
  const { meta } = respuesta;
  const familia = familiaDe(tipo);
  if (familia === 'tabular') {
    return {
      familia,
      filas: respuesta.data as FilaTabular[],
      columnas: respuesta.columnas ?? [],
      resumen: Array.isArray(respuesta.resumen) ? (respuesta.resumen as DatoResumen[]) : [],
      meta,
    };
  }
  const resumen = (respuesta.resumen ?? {}) as Record<string, unknown>;
  return familia === 'cobranza'
    ? { familia, filas: respuesta.data as FilaCobranza[], resumen, meta }
    : { familia, filas: respuesta.data as FilaMatriculas[], resumen, meta };
}

/** Número de un campo del resumen (Laravel envía importes como texto). */
export function cifra(valor: unknown): number {
  const n = Number(valor ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export const esColumnaNumerica = (columna: ColumnaTabular) => columna.formato === 'moneda' || columna.formato === 'numero';

/** Dominio de estado de una columna tabular, o `null` si no es un estado. */
export function dominioDeColumna(columna: ColumnaTabular): DominioEstado | null {
  if (columna.formato === 'estado_edicion') return 'convocatoria';
  if (columna.formato === 'estado_certificado') return 'certificado';
  return null;
}

/** Texto de una celda tabular, con el formato que pide la columna. */
export function textoCelda(columna: ColumnaTabular, valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  const texto = String(valor);
  const dominio = dominioDeColumna(columna);
  if (dominio) return estado(dominio, texto).texto;
  if (columna.formato === 'fecha') return fecha(texto);
  if (columna.formato === 'moneda') return moneda(texto);
  return texto;
}
