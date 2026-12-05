import type { PublicacionCurso } from '@/features/academico/tipos';
import { ETIQUETAS } from '@/lib/panel/formato';

export type RespuestaPublicacion = { message?: string; data: PublicacionCurso };

/** Vigencia de una ficha frente a hoy (Lima). Las fechas guardadas son AAAA-MM-DD y se comparan como texto. */
export function vigenciaDe(ficha: { vigente_desde: string; vigente_hasta: string } | null, hoy: string): 'vigente' | 'programada' | 'vencida' | null {
  if (!ficha) return null;
  if (ficha.vigente_hasta < hoy) return 'vencida';
  if (ficha.vigente_desde > hoy) return 'programada';
  return 'vigente';
}

export const nombreModalidad = (valor: string): string => ETIQUETAS.modalidad[valor as keyof typeof ETIQUETAS.modalidad] ?? valor;

export function rutaRelativaStorage(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname.startsWith('/storage/')) return parsed.pathname;
  } catch {
    // ignorar URL inválida
  }
  return url;
}
