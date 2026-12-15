import { describe, expect, it } from 'vitest';
import { esquemaAnulacion, esquemaExcepcion } from '../esquemas';

const valida = (motivo: string) => esquemaAnulacion.safeParse({ motivo });

describe('motivo de anulación o excepción de un certificado', () => {
  it('acepta de 5 a 300 caracteres, recortado y con saltos de línea', () => {
    const r = valida('  Error en el nombre\ndel estudiante.  ');
    expect(r.success && r.data.motivo).toBe('Error en el nombre\ndel estudiante.');
    expect(valida('x'.repeat(300)).success).toBe(true);
    expect(esquemaExcepcion.safeParse({ motivo_excepcion: 'Pago verificado en caja.' }).success).toBe(true);
  });

  it('rechaza motivos cortos, largos o con < >', () => {
    expect(valida('   abc ').success).toBe(false);
    expect(valida('x'.repeat(301)).success).toBe(false);
    expect(valida('Motivo <b>con etiqueta</b>').success).toBe(false);
    expect(esquemaExcepcion.safeParse({ motivo_excepcion: '' }).success).toBe(false);
  });
});

describe('motivo de anulación opcional', () => {
  it('admite vacío y, si se escribe algo corto, explica qué pasa', () => {
    expect(valida('   ').success).toBe(true);
    const r = valida('no');
    expect(r.success ? '' : r.error.issues[0]?.message).toBe('Indica un motivo de entre 5 y 300 caracteres.');
  });
});
