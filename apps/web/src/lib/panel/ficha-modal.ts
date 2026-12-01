/**
 * Una ficha en modal es el listado más `?ver=<id>` en la dirección (con `pestana` y, en cursos, `preparar`). Estas funciones
 * arman esas direcciones conservando los filtros del listado. Sirven en el servidor y en el navegador.
 */
const PARAMETROS_FICHA = ['ver', 'pestana', 'preparar'] as const;

function sinFicha(busqueda: string): URLSearchParams {
  const parametros = new URLSearchParams(busqueda);
  for (const nombre of PARAMETROS_FICHA) parametros.delete(nombre);
  return parametros;
}

export function rutaFicha(listado: string, id: number | string, busqueda = '', opciones: { pestana?: string; preparar?: boolean } = {}): string {
  const parametros = sinFicha(busqueda);
  parametros.set('ver', String(id));
  if (opciones.pestana) parametros.set('pestana', opciones.pestana);
  if (opciones.preparar) parametros.set('preparar', '1');
  return `${listado}?${parametros.toString()}`;
}

/** El listado tal como estaba, sin la ficha abierta. */
export function rutaSinFicha(listado: string, busqueda: string): string {
  const texto = sinFicha(busqueda).toString();
  return texto === '' ? listado : `${listado}?${texto}`;
}
