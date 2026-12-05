import { describe, expect, it } from 'vitest';
import { montoAEnviar, validarMatricula, type ContextoMatricula, type ValoresMatricula } from '../esquema';

const HOY = '2026-12-04';

const valores = (cambios: Partial<ValoresMatricula> = {}): ValoresMatricula => ({
  estudianteId: 1,
  cursoId: 2,
  fechaMatricula: HOY,
  observaciones: '',
  fechaPago: HOY,
  referencia: '',
  monto: '',
  motivo: '',
  ...cambios,
});

const contexto = (cambios: Partial<ContextoMatricula> = {}): ContextoMatricula => ({
  hoy: HOY,
  registraPago: false,
  modalidad: 'parcial',
  precioCentimos: null,
  requiereMotivo: false,
  ...cambios,
});

describe('validarMatricula', () => {
  it('acepta un registro sin pago completo', () => {
    expect(validarMatricula(valores(), contexto())).toBeNull();
  });

  it('exige estudiante y curso, con el nombre de campo de la API', () => {
    const errores = validarMatricula(valores({ estudianteId: null, cursoId: null }), contexto());
    expect(errores).toMatchObject({ estudiante_id: ['Selecciona un estudiante.'], curso_id: ['Selecciona un curso.'] });
  });

  it('rechaza fechas futuras, anteriores a 2020 o inexistentes', () => {
    for (const fecha of ['2026-12-05', '2019-12-31', '2026-02-30']) {
      expect(validarMatricula(valores({ fechaMatricula: fecha }), contexto())).toHaveProperty('fecha_matricula');
    }
  });

  it('pago parcial: pide un importe válido y menor que el precio', () => {
    const ctx = contexto({ registraPago: true, precioCentimos: 25000 });
    expect(validarMatricula(valores({ monto: '' }), ctx)).toHaveProperty('monto');
    expect(validarMatricula(valores({ monto: '250' }), ctx)?.monto?.[0]).toContain('menos de');
    expect(validarMatricula(valores({ monto: '100,50' }), ctx)).toBeNull();
  });

  it('pago completo con precio: no pide importe', () => {
    expect(validarMatricula(valores(), contexto({ registraPago: true, modalidad: 'pagada', precioCentimos: 25000 }))).toBeNull();
  });

  it('valida la fecha del pago y la referencia solo cuando se registra el pago', () => {
    const conPago = contexto({ registraPago: true, modalidad: 'pagada', precioCentimos: 100 });
    expect(validarMatricula(valores({ fechaPago: '2030-01-01', referencia: '<x>' }), conPago)).toMatchObject({ fecha_pago: expect.any(Array), referencia: expect.any(Array) });
    expect(validarMatricula(valores({ fechaPago: '2030-01-01', referencia: '<x>' }), contexto())).toBeNull();
  });

  it('anular en la edición pide un motivo de 3 a 200 caracteres', () => {
    const ctx = contexto({ requiereMotivo: true });
    expect(validarMatricula(valores({ motivo: 'no' }), ctx)).toHaveProperty('motivo');
    expect(validarMatricula(valores({ motivo: 'x'.repeat(201) }), ctx)).toHaveProperty('motivo');
    expect(validarMatricula(valores({ motivo: 'Cambio de horario' }), ctx)).toBeNull();
  });
});

describe('montoAEnviar', () => {
  it('en pago completo envía el precio del curso', () => {
    expect(montoAEnviar('pagada', '10', 25000)).toBe('250.00');
  });

  it('en pago parcial envía lo escrito, normalizado', () => {
    expect(montoAEnviar('parcial', '100,5', 25000)).toBe('100.5');
  });

  it('sin importe escrito ni precio no envía nada', () => {
    expect(montoAEnviar('pagada', ' ', null)).toBeNull();
  });
});
