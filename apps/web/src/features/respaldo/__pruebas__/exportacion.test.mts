import { describe, expect, it } from 'vitest';
import { clavesDePaquete, consultaExportacion, errorExportacion } from '../exportacion';

const secciones = [
  { clave: 'b', etiqueta: 'B' },
  { clave: 'a', etiqueta: 'A', grupo: 'academico' as const },
  { clave: 'f', etiqueta: 'F', grupo: 'finanzas' as const },
];

describe('exportación de datos', () => {
  it('cada paquete incluye las secciones de su área, y «todo» las incluye todas', () => {
    expect(clavesDePaquete(secciones, 'todo')).toEqual(['b', 'a', 'f']);
    expect(clavesDePaquete(secciones, 'academico')).toEqual(['a']);
    expect(clavesDePaquete(secciones, 'atencion')).toEqual([]);
  });

  it('solo envía la lista de tablas si no van todas', () => {
    const base = { seleccionadas: ['a', 'b'], total: 2, desde: '', hasta: '' };
    expect(consultaExportacion(base)).toBe('');
    expect(consultaExportacion({ ...base, seleccionadas: ['a'] })).toBe('?tablas=a');
    expect(consultaExportacion({ ...base, desde: '2026-01-01' })).toBe('?desde=2026-01-01');
  });

  it('valida el paquete y el orden de las fechas', () => {
    expect(errorExportacion([], '', '')).toMatch(/no tiene datos/);
    expect(errorExportacion(['a'], '2026-12-02', '2026-12-01')).toMatch(/posterior/);
    expect(errorExportacion(['a'], '2026-12-01', '2026-12-02')).toBeNull();
  });
});
