import type { MotivoOculta, PublicacionCurso } from '@/features/academico/tipos';
import { ETIQUETAS } from '@/lib/panel/formato';

export type RespuestaPublicacion = { message?: string; data: PublicacionCurso };

/** Vigencia de una ficha frente a hoy (Lima). Las fechas guardadas son AAAA-MM-DD y se comparan como texto. */
export function vigenciaDe(ficha: { vigente_desde: string; vigente_hasta: string } | null, hoy: string): 'vigente' | 'programada' | 'vencida' | null {
  if (!ficha) return null;
  if (ficha.vigente_hasta < hoy) return 'vencida';
  if (ficha.vigente_desde > hoy) return 'programada';
  return 'vigente';
}

/** Clave del estado «web» de un curso (dominio `publicacionWeb`): visible, o el motivo por el que la web no lo muestra. */
export const estadoWeb = (c: { visible_en_web: boolean; motivo_oculta: MotivoOculta | null }): string => (c.visible_en_web ? 'visible' : (c.motivo_oculta ?? 'no_publicada'));

/** Frase que explica en el panel por qué la web no muestra la ficha. */
export const EXPLICACION_OCULTA: Record<MotivoOculta, string> = {
  curso_eliminado: 'El curso está eliminado: no se ve en la web ni en el chatbot. Si lo restauras, la ficha vuelve tal como estaba.',
  curso_inactivo: 'El curso no está activo: la web no lo muestra. Actívalo para que la ficha vuelva a verse.',
  no_publicada: 'La ficha no está publicada.',
  programada: 'La publicación está programada: la web la mostrará desde la fecha «Vigente desde».',
  vencida: 'La vigencia terminó: la web ya no la muestra. Renueva la vigencia y vuelve a publicar.',
  catalogo_apagado: 'El catálogo de la web está desactivado en la configuración del sistema, así que ningún curso se muestra.',
  autor_sin_permiso: 'La web no la muestra porque quien la autorizó ya no tiene permiso para publicar (o su cuenta ya no existe). Vuelve a publicarla con tu usuario.',
};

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
