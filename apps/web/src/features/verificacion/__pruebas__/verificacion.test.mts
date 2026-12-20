import { describe, expect, it } from 'vitest';
import { PATRON_CODIGO_CERTIFICADO, clasificarVerificacion, fechaLarga, normalizarCodigo } from '@/lib/verificacion-certificado';

const DATOS = { codigo: 'HORUS-2026-0001', curso: 'Excel', fecha_emision: '2026-12-20', titular_abreviado: 'A. P. C.' };

describe('clasificarVerificacion', () => {
  it('200 con valido=true → válido, con los datos ampliados', () => {
    const r = clasificarVerificacion(200, { data: { ...DATOS, valido: true, duracion_horas: 40, edicion: 'ED-1' } });
    expect(r).toEqual({ estado: 'valido', datos: { ...DATOS, duracion_horas: 40, edicion: 'ED-1' } });
  });

  it('200 con valido=false → anulado', () => {
    expect(clasificarVerificacion(200, { data: { ...DATOS, valido: false, estado: 'anulado' } }).estado).toBe('anulado');
  });

  it('tolera la ausencia de los campos ampliados (API anterior)', () => {
    const r = clasificarVerificacion(200, { data: { ...DATOS, valido: true } });
    expect(r).toEqual({ estado: 'valido', datos: { ...DATOS, duracion_horas: null, edicion: null } });
  });

  it('404 → no encontrado; cualquier otro error o cuerpo inválido → no disponible', () => {
    expect(clasificarVerificacion(404, null).estado).toBe('no_encontrado');
    expect(clasificarVerificacion(500, null).estado).toBe('no_disponible');
    expect(clasificarVerificacion(401, null).estado).toBe('no_disponible');
    expect(clasificarVerificacion(200, { data: { valido: true } }).estado).toBe('no_disponible');
    expect(clasificarVerificacion(200, null).estado).toBe('no_disponible');
  });
});

describe('código', () => {
  it('normaliza mayúsculas y espacios', () => {
    expect(normalizarCodigo('  horus-2026- 0001 ')).toBe('HORUS-2026-0001');
  });

  it('valida el mismo formato que la API', () => {
    expect(PATRON_CODIGO_CERTIFICADO.test('HORUS-2026-0001')).toBe(true);
    for (const malo of ['', 'abc', "HORUS' OR 1=1", 'HORUS 2026', 'x'.repeat(33), 'ñandú-2026']) expect(PATRON_CODIGO_CERTIFICADO.test(malo)).toBe(false);
  });
});

describe('fechaLarga', () => {
  it('formatea AAAA-MM-DD en español', () => {
    expect(fechaLarga('2026-12-20')).toBe('20 de diciembre de 2026');
    expect(fechaLarga('2026-01-05')).toBe('5 de enero de 2026');
  });

  it('devuelve el texto original si no entiende el formato', () => {
    expect(fechaLarga('mañana')).toBe('mañana');
  });
});
