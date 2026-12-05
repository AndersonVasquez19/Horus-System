/** Lógica pura de «Exportar datos»: grupos, rangos rápidos, consulta de descarga y tamaños. */
import { sumarDias } from '@/lib/panel/formato';
import type { GrupoRespaldo, SeccionRespaldo } from './tipos';

export const GRUPOS: readonly { grupo: GrupoRespaldo; etiqueta: string }[] = [
  { grupo: 'academico', etiqueta: 'Académico' },
  { grupo: 'finanzas', etiqueta: 'Finanzas' },
  { grupo: 'atencion', etiqueta: 'Atención y control' },
  { grupo: 'administracion', etiqueta: 'Administración' },
];

export const grupoDe = (s: SeccionRespaldo): GrupoRespaldo => s.grupo ?? 'administracion';

/** Secciones por área, en el orden de `GRUPOS` y sin áreas vacías. */
export const agrupar = (secciones: readonly SeccionRespaldo[]) =>
  GRUPOS.map((g) => ({ ...g, secciones: secciones.filter((s) => grupoDe(s) === g.grupo) })).filter((g) => g.secciones.length > 0);

export type RangoRapido = 'mes' | '30d' | 'anio' | 'todo';

/** Rango de fechas (AAAA-MM-DD, vacío = sin límite) a partir de hoy en Lima. */
export function rangoRapido(tipo: RangoRapido, hoy: string): { desde: string; hasta: string } {
  if (tipo === 'todo') return { desde: '', hasta: '' };
  if (tipo === '30d') return { desde: sumarDias(hoy, -29), hasta: hoy };
  if (tipo === 'mes') return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
  return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
}

/**
 * Consulta de `compartido/respaldo/exportar`. Sin `tablas` Laravel incluye todas, así que la lista se envía cuando no van
 * todas o cuando el panel oculta alguna sección que Laravel sí exportaría (el libro de reclamaciones apagado).
 */
export function consultaExportacion(opciones: { seleccionadas: readonly string[]; total: number; desde: string; hasta: string; listaObligatoria: boolean }): string {
  const qs = new URLSearchParams();
  if (opciones.listaObligatoria || opciones.seleccionadas.length < opciones.total) qs.set('tablas', opciones.seleccionadas.join(','));
  if (opciones.desde !== '') qs.set('desde', opciones.desde);
  if (opciones.hasta !== '') qs.set('hasta', opciones.hasta);
  const texto = qs.toString();
  return texto === '' ? '' : `?${texto}`;
}

/** Error del formulario antes de descargar, o `null`. */
export function errorExportacion(seleccionadas: readonly string[], desde: string, hasta: string): string | null {
  if (seleccionadas.length === 0) return 'Selecciona al menos una sección para descargar.';
  if (desde !== '' && hasta !== '' && desde > hasta) return 'La fecha «Desde» no puede ser posterior a «Hasta».';
  return null;
}

const MB = 1024 * 1024;
/** Copias mayores que esto pueden no pasar por el puente web (carga en memoria y 30 s de límite). */
export const COPIA_GRANDE_BYTES = 4 * MB;

export function tamanoArchivo(bytes: number): string {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('es-PE')} KB`;
  return `${(bytes / MB).toLocaleString('es-PE', { maximumFractionDigits: 1 })} MB`;
}
