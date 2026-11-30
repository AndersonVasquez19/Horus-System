/**
 * La ficha de un curso es un modal sobre el listado, controlado por la dirección: `?ver=<id>` (más `pestana` y `preparar`).
 * Estas funciones arman esas direcciones conservando los filtros del listado. Sirven en el servidor y en el navegador.
 */
export const LISTADO_CURSOS = '/admin/academico/cursos';

const PARAMETROS_FICHA = ['ver', 'pestana', 'preparar'] as const;

function sinFicha(busqueda: string): URLSearchParams {
  const parametros = new URLSearchParams(busqueda);
  for (const nombre of PARAMETROS_FICHA) parametros.delete(nombre);
  return parametros;
}

export function rutaFichaCurso(
  id: number | string,
  busqueda = '',
  opciones: { pestana?: 'publicacion'; preparar?: boolean } = {},
): string {
  const parametros = sinFicha(busqueda);
  parametros.set('ver', String(id));
  if (opciones.pestana) parametros.set('pestana', opciones.pestana);
  if (opciones.preparar) parametros.set('preparar', '1');
  return `${LISTADO_CURSOS}?${parametros.toString()}`;
}

/** El listado tal como estaba, sin la ficha abierta. */
export function rutaSinFichaCurso(busqueda: string): string {
  const texto = sinFicha(busqueda).toString();
  return texto === '' ? LISTADO_CURSOS : `${LISTADO_CURSOS}?${texto}`;
}
