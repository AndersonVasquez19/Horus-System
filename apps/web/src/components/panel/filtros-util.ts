/**
 * Cuenta cuántos filtros aplicados pertenecen al panel de filtros desplegable,
 * excluyendo la barra de búsqueda visible (`Búsqueda: ...` / `Persona: ...`).
 */
export function contarFiltrosPanel(aplicados: readonly { etiqueta: string }[]): number {
  return aplicados.filter((f) => !/^(Búsqueda|Persona):\s/.test(f.etiqueta)).length;
}
