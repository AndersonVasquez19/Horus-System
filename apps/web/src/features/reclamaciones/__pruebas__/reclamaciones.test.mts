import { describe, expect, it } from 'vitest';
import { crearEsquemaAceptacion, crearEsquemaPropuesta, crearEsquemaRechazo, crearEsquemaRespuesta, esquemaNota } from '../esquemas';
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

  it('la propuesta exige confirmar el envío solo con el correo activo', () => {
    const datos = { asunto: 'Propuesta', cuerpo: 'Texto', confirmar_envio: false };
    expect(crearEsquemaPropuesta(true).safeParse(datos).success).toBe(false);
    expect(crearEsquemaPropuesta(false).safeParse(datos).success).toBe(true);
  });

  it('la respuesta por carta exige constancia; por correo, confirmación', () => {
    const base = { respuesta: 'Respuesta', constancia: '', confirmar_envio: false };
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'carta' }).success).toBe(false);
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'carta', constancia: 'Cargo 123' }).success).toBe(true);
    expect(crearEsquemaRespuesta(true).safeParse({ ...base, canal: 'correo' }).success).toBe(false);
    expect(crearEsquemaRespuesta(false).safeParse({ ...base, canal: 'correo' }).success).toBe(true);
  });

  it('las fechas de recepción no pueden ser futuras ni anteriores a 2020', () => {
    expect(crearEsquemaRechazo(HOY).safeParse({ fecha_recepcion: '2026-12-05', nota: '' }).success).toBe(false);
    expect(crearEsquemaRechazo(HOY).safeParse({ fecha_recepcion: '2019-12-31', nota: '' }).success).toBe(false);
    expect(crearEsquemaAceptacion(HOY).safeParse({ fecha_recepcion: HOY, medio: 'correo', constancia: 'Correo del 4/12' }).success).toBe(true);
  });
});
