import { describe, expect, it } from 'vitest';
import { agruparResultados } from '../grupos';

describe('agruparResultados', () => {
  it('ordena los grupos, omite los vacíos y da a cada resultado su destino', () => {
    const grupos = agruparResultados(
      {
        reclamaciones: [{ identificador: 'r-1', texto: 'LRV-1', detalle: '' }],
        estudiantes: [{ id: 3, texto: 'Quispe, Ana', detalle: 'DNI 70000001' }],
        cursos: [],
        ediciones: [{ identificador: 'abc', texto: 'CNV-2026-0001', detalle: 'Curso 1' }],
        pagos: [{ identificador: 'o-1', matricula_id: null, texto: 'Op. 123', detalle: '' }],
      },
      'ana',
    );
    expect(grupos.map((g) => g.titulo)).toEqual(['Estudiantes', 'Convocatorias', 'Pagos', 'Reclamaciones']);
    expect(grupos[0]?.items[0]?.href).toBe('/admin/academico/estudiantes?ver=3');
    expect(grupos[0]?.verTodos).toBe('/admin/academico/estudiantes?busqueda=ana');
    expect(grupos[1]?.items[0]?.href).toBe('/admin/academico/convocatorias/abc');
    // Un pago sin matrícula lleva al listado de matrículas.
    expect(grupos[2]?.items[0]?.href).toBe('/admin/academico/matriculas');
  });

  it('sin grupos no devuelve nada', () => {
    expect(agruparResultados({})).toEqual([]);
  });
});
