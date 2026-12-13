import { describe, expect, it } from 'vitest';
import { rutas } from '@/lib/panel/rutas';
import { enlaceEntidad } from '../enlaces';

describe('enlaceEntidad', () => {
  it('lleva cada entidad conocida a su página', () => {
    expect(enlaceEntidad('App\\Models\\Matricula', 7)).toBe(rutas.matriculas.detalle(7));
    expect(enlaceEntidad('App\\Models\\Estudiante', 3)).toBe(rutas.estudiantes.ficha(3));
    expect(enlaceEntidad('App\\Models\\User', 2)).toBe(rutas.usuarios());
    expect(enlaceEntidad('App\\Models\\Role', 4)).toBe(rutas.roles);
    expect(enlaceEntidad('App\\Models\\TransaccionPago', 9)).toBe(rutas.matriculas.listado());
  });

  it('sin modelo, sin id o con un modelo desconocido no enlaza', () => {
    expect(enlaceEntidad(null, 1)).toBeNull();
    expect(enlaceEntidad('App\\Models\\Curso', null)).toBeNull();
    expect(enlaceEntidad('App\\Models\\Otro', 1)).toBeNull();
  });
});
