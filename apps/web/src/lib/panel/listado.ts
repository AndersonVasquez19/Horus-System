/**
 * Plomería común de las páginas de listado (sin interfaz): qué parámetros acepta la página, cuáles viajan a la
 * exportación, cuáles están aplicados y si hay filtros. Antes cada página repetía estas cuatro cosas a mano.
 */
export type ParametrosUrl = Record<string, string | string[] | undefined>;

/** Construye la cadena de consulta con solo los parámetros permitidos y no vacíos: `?a=1&b=2` o vacío. */
export function consulta(parametros: ParametrosUrl, permitidos: readonly string[]): string {
  const busqueda = new URLSearchParams();
  for (const nombre of permitidos) {
    const valor = parametros[nombre];
    const texto = Array.isArray(valor) ? valor[0] : valor;
    if (typeof texto === 'string' && texto.trim() !== '') busqueda.set(nombre, texto.trim().slice(0, 200));
  }
  const texto = busqueda.toString();
  return texto === '' ? '' : `?${texto}`;
}

/** Parámetros de paginación y presentación: nunca filtran ni viajan a la exportación. */
const NO_FILTRAN = new Set(['page', 'per_page', 'sort']);
/** Parámetros que solo existen en la URL de la página (modales, pestañas), nunca hacia la API. */
const SOLO_PAGINA = new Set(['ver', 'pestana', 'preparar', 'nueva', 'editar']);

/** Primer valor de un parámetro, recortado; vacío si no viene. */
export function parametro(parametros: ParametrosUrl, nombre: string): string {
  const valor = parametros[nombre];
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return typeof texto === 'string' ? texto.trim() : '';
}

export interface DefinicionListado<P extends string> {
  /** Ruta de la API del panel (sin `/api/panel/v1/`), p. ej. `academico/cursos`. */
  api: string;
  /** Ruta de la página en el panel, p. ej. `rutas.cursos.listado()`. */
  ruta: string;
  /** Parámetros de la URL que la página acepta y reenvía a la API (incluidos `page`, `per_page` y `sort`). */
  parametros: readonly P[];
  /** Orden predeterminado cuando la URL no trae `sort`. */
  ordenPredeterminado?: string;
}

export interface Listado<P extends string> {
  definicion: DefinicionListado<P>;
  /** Consulta para la API: `?a=1&b=2` o vacío. */
  consultaApi: string;
  /** Ruta de la API con su consulta, lista para `consultarPanel`. */
  rutaApi: string;
  /** Ruta de la página con su consulta (para volver tras iniciar sesión). */
  rutaPagina: string;
  /** Filtros de la exportación: los mismos de la página, sin paginación ni orden. */
  consultaExportacion: string;
  /** Valores aplicados (sin `page`), para chips y enlaces de orden. */
  actuales: Record<string, string>;
  /** Orden aplicado o el predeterminado. */
  orden: string;
  /** ¿Hay algún filtro aplicado (sin contar paginación ni orden)? */
  hayFiltros: boolean;
  valor: (nombre: P) => string;
  /**
   * Filtros aplicados como fichas quitables. Solo aparecen los parámetros con etiqueta, p. ej.
   * `{ estado: (v) => 'Estado: ' + v }`.
   * Cada ficha enlaza al listado sin ese filtro (y vuelve a la primera página).
   */
  aplicados: (etiquetas: Partial<Record<P, (valor: string) => string>>) => { etiqueta: string; quitar: string }[];
}

/** Declara un listado una sola vez; la página llama a `leer(searchParams)` para obtener todo lo derivado. */
export function definirListado<P extends string>(definicion: DefinicionListado<P>) {
  for (const nombre of definicion.parametros) {
    if (SOLO_PAGINA.has(nombre)) throw new Error(`«${nombre}» es un parámetro de la página, no del listado.`);
  }
  const exportables = definicion.parametros.filter((nombre) => !NO_FILTRAN.has(nombre) || nombre === 'sort');

  return {
    definicion,
    leer(parametros: ParametrosUrl): Listado<P> {
      const consultaApi = consulta(parametros, definicion.parametros);
      const actuales = Object.fromEntries(
        definicion.parametros.filter((n) => n !== 'page' && parametro(parametros, n) !== '').map((n) => [n, parametro(parametros, n)]),
      );
      const hayFiltros = Object.keys(actuales).some((n) => !NO_FILTRAN.has(n));
      return {
        definicion,
        consultaApi,
        rutaApi: `${definicion.api}${consultaApi}`,
        rutaPagina: `${definicion.ruta}${consultaApi}`,
        consultaExportacion: consulta(parametros, exportables),
        actuales,
        orden: parametro(parametros, 'sort') || definicion.ordenPredeterminado || '',
        hayFiltros,
        valor: (nombre: P) => parametro(parametros, nombre),
        aplicados: (etiquetas) =>
          definicion.parametros.flatMap((nombre) => {
            const rotular = etiquetas[nombre];
            const valor = actuales[nombre];
            if (!rotular || valor === undefined || NO_FILTRAN.has(nombre)) return [];
            const resto = new URLSearchParams(Object.entries(actuales).filter(([n]) => n !== nombre));
            const texto = resto.toString();
            return [{ etiqueta: rotular(valor), quitar: texto === '' ? definicion.ruta : `${definicion.ruta}?${texto}` }];
          }),
      };
    },
  };
}
