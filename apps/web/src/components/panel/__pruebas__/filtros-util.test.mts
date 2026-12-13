import { describe, expect, it } from 'vitest';
import { contarFiltrosPanel } from '../filtros-util';

describe('contarFiltrosPanel', () => {
  it('excluye las etiquetas de la barra de búsqueda y cuenta solo los filtros del panel', () => {
    expect(
      contarFiltrosPanel([
        { etiqueta: 'Búsqueda: Matías' },
        { etiqueta: 'Persona: admin@horusgroup.com' },
        { etiqueta: 'Estado: Pagada' },
        { etiqueta: 'Desde 01 dic. 2026' },
      ]),
    ).toBe(2);
  });

  it('devuelve 0 cuando solo hay búsqueda activa o ningún filtro', () => {
    expect(contarFiltrosPanel([{ etiqueta: 'Búsqueda: curso' }])).toBe(0);
    expect(contarFiltrosPanel([])).toBe(0);
  });
});
