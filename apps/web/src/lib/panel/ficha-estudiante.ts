import { rutaFicha } from './ficha-modal';

/** La ficha de un estudiante es un modal sobre el listado de estudiantes. */
export const LISTADO_ESTUDIANTES = '/admin/academico/estudiantes';

export function rutaFichaEstudiante(id: number | string, busqueda = ''): string {
  return rutaFicha(LISTADO_ESTUDIANTES, id, busqueda);
}
