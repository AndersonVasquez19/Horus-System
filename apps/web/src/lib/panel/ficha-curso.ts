import { rutaFicha } from './ficha-modal';

/** La ficha de un curso es un modal sobre el listado de cursos. */
export const LISTADO_CURSOS = '/admin/academico/cursos';

export function rutaFichaCurso(
  id: number | string,
  busqueda = '',
  opciones: { pestana?: 'publicacion'; preparar?: boolean } = {},
): string {
  return rutaFicha(LISTADO_CURSOS, id, busqueda, opciones);
}
