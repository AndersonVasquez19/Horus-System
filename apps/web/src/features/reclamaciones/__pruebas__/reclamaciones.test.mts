import { describe, expect, it } from 'vitest';
import { crearEsquemaRespuesta, esquemaNota } from '../esquemas';
import { diasCalendario, semaforoPlazo } from '../plazo';

const HOY = '2026-12-04';

describe('semaforoPlazo', () => {
  const caso = (fecha_limite: string, extra = {}) => ({ estado: 'abierto', fecha_limite, plazo_suspendido: false, ...extra });

  it('marca vencidas, hoy, por vencer y con margen', () => {
    expect(semaforoPlazo(caso('2026-12-01'), HOY)).toEqual({ texto: 'Vencida hace 3 d', tono: 'peligro' });
    expect(semaforoPlazo(caso(HOY), HOY)?.texto).toBe('Vence hoy');
    expect(semaforoPlazo(caso('2026-12-06'), HOY)).toEqual({ texto: 'Vence en 2 d', tono: 'aviso' });
    expect(semaforoPlazo(caso('2026-12-20'), HOY)?.tono).toBe('exito');
  });

  it('un caso cerrado no tiene semáforo y uno suspendido lo indica', () => {
    expect(semaforoPlazo(caso('2026-12-01', { estado: 'respondido' }), HOY)).toBeNull();
    expect(semaforoPlazo(caso('2026-12-01', { plazo_suspendido: true }), HOY)?.texto).toBe('Plazo suspendido');
  });

  it('diasCalendario cruza meses', () => {
    expect(diasCalendario('2026-11-30', '2026-12-02')).toBe(2);
  });
});

describe('esquemas de gestión', () => {
  it('la nota no puede ir vacía', () => {
    expect(esquemaNota.safeParse({ nota: '   ' }).success).toBe(false);
  });

  it('la respuesta por carta exige constancia; por correo, confirmación', () => {
    const base = { respuesta: 'Respuesta', constancia: '', confirmar_envio: false };
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'carta' }).success).toBe(false);
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'carta', constancia: 'Cargo 123' }).success).toBe(true);
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'correo' }).success).toBe(false);
    expect(crearEsquemaRespuesta(false).safeParse({ ...base, canal: 'correo' }).success).toBe(true);
  });
});
