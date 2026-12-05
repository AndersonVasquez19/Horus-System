import { describe, expect, it } from 'vitest';
import { cuerpoSuspension, esquemaSuspension } from '../esquemas';

describe('esquemaSuspension', () => {
  it('acepta días en rango y motivo vacío', () => {
    expect(esquemaSuspension.safeParse({ dias: '30', motivo: '' }).success).toBe(true);
    expect(esquemaSuspension.safeParse({ dias: ' 3650 ', motivo: 'Fin de contrato' }).success).toBe(true);
  });

  it('rechaza días fuera de rango o no enteros', () => {
    for (const dias of ['0', '3651', '2.5', '-1', '', 'diez']) {
      expect(esquemaSuspension.safeParse({ dias, motivo: '' }).success).toBe(false);
    }
  });

  it('rechaza < y > en el motivo', () => {
    expect(esquemaSuspension.safeParse({ dias: '1', motivo: '<b>' }).success).toBe(false);
  });
});

describe('cuerpoSuspension', () => {
  it('convierte los días y omite el motivo vacío', () => {
    expect(cuerpoSuspension({ dias: ' 15 ', motivo: '  ' })).toEqual({ dias: 15 });
    expect(cuerpoSuspension({ dias: '7', motivo: ' Revisión ' })).toEqual({ dias: 7, motivo: 'Revisión' });
  });
});
