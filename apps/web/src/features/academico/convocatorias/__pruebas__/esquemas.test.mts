import { describe, expect, it } from 'vitest';
import { fechasSiguiente, nombreSugerido, validarConvocatoria, validarHorarios, validarSiguiente } from '../esquemas';

const datos = { nombre: '', modalidad: 'presencial', fecha_inicio: '2026-12-01', fecha_fin: '2026-12-30', cupos_maximos: '10' };

describe('validarConvocatoria', () => {
  it('acepta una convocatoria válida', () => {
    expect(validarConvocatoria(datos, 3)).toBeNull();
  });

  it('en el alta exige el curso; en la edición no se envía', () => {
    expect(validarConvocatoria(datos, null)).toEqual({ curso_id: ['Selecciona un curso.'] });
    expect(validarConvocatoria(datos, undefined)).toBeNull();
  });

  it('cupos: entero de 1 a 10', () => {
    for (const cupos of ['0', '11', '2.5', '', 'x']) expect(validarConvocatoria({ ...datos, cupos_maximos: cupos }, 3)).toHaveProperty('cupos_maximos');
  });

  it('fechas dentro de 2020–2035 y el fin no antes del inicio', () => {
    expect(validarConvocatoria({ ...datos, fecha_inicio: '2019-12-31' }, 3)).toHaveProperty('fecha_inicio');
    expect(validarConvocatoria({ ...datos, fecha_fin: '2026-11-30' }, 3)).toEqual({ fecha_fin: ['La fecha de fin debe ser igual o posterior al inicio.'] });
  });

  it('rechaza < y > en el nombre', () => {
    expect(validarConvocatoria({ ...datos, nombre: '<b>' }, 3)).toHaveProperty('nombre');
  });
});

describe('validarSiguiente', () => {
  it('permite dejar los cupos vacíos', () => {
    expect(validarSiguiente({ nombre: '', fecha_inicio: '2027-01-06', fecha_fin: '2027-02-04', cupos_maximos: '' })).toBeNull();
  });
});

describe('validarHorarios', () => {
  it('pide horas completas y el fin después del inicio', () => {
    expect(validarHorarios([{ dia_semana: '1', hora_inicio: '', hora_fin: '10:00' }])).toEqual({ 'horarios.0.hora_inicio': ['Indica la hora de inicio.'] });
    expect(validarHorarios([{ dia_semana: '1', hora_inicio: '10:00', hora_fin: '09:00' }])).toHaveProperty(['horarios.0.hora_fin']);
  });

  it('marca el segundo bloque que se cruza el mismo día', () => {
    const cruzados = [
      { dia_semana: '2', hora_inicio: '18:00', hora_fin: '20:00' },
      { dia_semana: '2', hora_inicio: '19:00', hora_fin: '21:00' },
    ];
    expect(validarHorarios(cruzados)).toEqual({ 'horarios.1.hora_inicio': ['Este bloque se cruza con otro horario del mismo día.'] });
    expect(validarHorarios([cruzados[0], { ...cruzados[1], dia_semana: '4' }])).toBeNull();
  });

  it('sin bloques es válido (quita el horario)', () => {
    expect(validarHorarios([])).toBeNull();
  });
});

describe('fechasSiguiente', () => {
  it('empieza una semana después del fin y conserva la duración', () => {
    expect(fechasSiguiente('2026-12-01', '2026-12-30', '2026-11-01')).toEqual({ inicio: '2027-01-06', fin: '2027-02-04' });
  });

  it('si esa fecha ya pasó, empieza mañana', () => {
    expect(fechasSiguiente('2026-01-01', '2026-01-10', '2026-12-04')).toEqual({ inicio: '2026-12-05', fin: '2026-12-14' });
  });
});

describe('nombreSugerido', () => {
  it('«Curso · mes año»', () => {
    expect(nombreSugerido({ nombre: 'Excel' }, '2027-03-15')).toBe('Excel · marzo 2027');
    expect(nombreSugerido(null, '2027-03-15')).toBe('');
  });
});
