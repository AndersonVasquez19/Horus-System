import { describe, expect, it } from 'vitest';
import { esLectura, formatearDetalleAuditoria, tonoAccion } from '../formato-detalle';

describe('formatearDetalleAuditoria', () => {
  it('filtra ruido técnico y formatea montos, fechas, planes, cuotas e identificadores', () => {
    const items = formatearDetalleAuditoria([
      'Estudiante id: 12',
      'Curso: 8',
      'Convocatoria id: sin dato',
      'Fecha matricula: 2026-12-13',
      'Monto total: 240.00',
      'Plan: completo',
      'Cuotas: 1',
      'Efecto cupo: ocupa',
      'Revision: 1',
      'Con excepcion: No',
      'Reenvio: No',
      'Reemplazo: No',
    ]);

    expect(items).toEqual([
      { etiqueta: 'Monto total', valor: 'S/\u00a0240.00' },
      { etiqueta: 'Plan', valor: 'Completo' },
      { etiqueta: 'Cuotas', valor: '1 cuota' },
      { etiqueta: 'Estudiante', valor: '#12' },
      { etiqueta: 'Curso', valor: '#8' },
      { etiqueta: 'Fecha de matrícula', valor: '13 dic. 2026' },
    ]);
  });

  it('conserva banderas relevantes cuando su valor es Sí y traduce campos editados', () => {
    const items = formatearDetalleAuditoria([
      'Código: HORUS-2026-0002',
      'Con excepcion: Sí',
      'Datos modificados: telefono, fecha nacimiento',
      'Cuotas: 3',
    ]);

    expect(items).toEqual([
      { etiqueta: 'Código', valor: 'HORUS-2026-0002' },
      { etiqueta: 'Cuotas', valor: '3 cuotas' },
      { etiqueta: 'Campos editados', valor: 'telefono, fecha nacimiento' },
      { etiqueta: 'Con excepción', valor: 'Sí' },
    ]);
  });

  it('preserva líneas sin separador de dos puntos como detalle genérico', () => {
    expect(formatearDetalleAuditoria(['Exportación completada'])).toEqual([
      { etiqueta: 'Detalle', valor: 'Exportación completada' },
    ]);
  });
});

describe('tonoAccion y esLectura', () => {
  it('asigna el tono semántico esperado a alertas, altas, cambios e info', () => {
    expect(tonoAccion('login_failed')).toBe('peligro');
    expect(tonoAccion('matricula_anulada')).toBe('peligro');
    expect(tonoAccion('certificado_emitido')).toBe('exito');
    expect(tonoAccion('pago_confirmado')).toBe('exito');
    expect(tonoAccion('estudiante_modificado')).toBe('aviso');
    expect(tonoAccion('pago_reversado')).toBe('aviso');
    expect(tonoAccion('login')).toBe('info');
    expect(tonoAccion('reclamaciones_bandeja_consultada')).toBe('info');
    expect(tonoAccion('evento_personalizado')).toBe('neutro');
  });

  it('distingue acciones de solo lectura frente a escrituras o fallos', () => {
    expect(esLectura('login')).toBe(true);
    expect(esLectura('reclamaciones_bandeja_consultada')).toBe(true);
    expect(esLectura('login_failed')).toBe(false);
    expect(esLectura('pago_confirmado')).toBe(false);
  });
});
