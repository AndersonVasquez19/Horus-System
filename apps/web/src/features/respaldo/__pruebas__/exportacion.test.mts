import { describe, expect, it } from 'vitest';
import { agrupar, consultaExportacion, errorExportacion, rangoRapido, tamanoArchivo } from '../exportacion';

describe('exportación de datos', () => {
  it('agrupa por área en orden fijo y manda lo que no tiene grupo a Administración', () => {
    const grupos = agrupar([{ clave: 'b', etiqueta: 'B' }, { clave: 'a', etiqueta: 'A', grupo: 'academico' }]);
    expect(grupos.map((g) => [g.grupo, g.secciones.map((s) => s.clave)])).toEqual([
      ['academico', ['a']],
      ['administracion', ['b']],
    ]);
  });

  it('calcula los rangos rápidos desde hoy', () => {
    expect(rangoRapido('mes', '2026-12-04')).toEqual({ desde: '2026-12-01', hasta: '2026-12-04' });
    expect(rangoRapido('30d', '2026-12-04')).toEqual({ desde: '2026-11-05', hasta: '2026-12-04' });
    expect(rangoRapido('anio', '2026-12-04')).toEqual({ desde: '2026-01-01', hasta: '2026-12-04' });
    expect(rangoRapido('todo', '2026-12-04')).toEqual({ desde: '', hasta: '' });
  });

  it('solo envía la lista de tablas si no van todas o si es obligatoria', () => {
    const base = { seleccionadas: ['a', 'b'], total: 2, desde: '', hasta: '', listaObligatoria: false };
    expect(consultaExportacion(base)).toBe('');
    expect(consultaExportacion({ ...base, seleccionadas: ['a'] })).toBe('?tablas=a');
    expect(consultaExportacion({ ...base, listaObligatoria: true, desde: '2026-01-01' })).toBe('?tablas=a%2Cb&desde=2026-01-01');
  });

  it('valida la selección y el orden de las fechas', () => {
    expect(errorExportacion([], '', '')).toMatch(/al menos una sección/);
    expect(errorExportacion(['a'], '2026-12-02', '2026-12-01')).toMatch(/posterior/);
    expect(errorExportacion(['a'], '2026-12-01', '2026-12-02')).toBeNull();
  });

  it('expresa el tamaño en KB o MB', () => {
    expect(tamanoArchivo(10)).toBe('1 KB');
    expect(tamanoArchivo(5 * 1024 * 1024)).toBe('5 MB');
  });
});
