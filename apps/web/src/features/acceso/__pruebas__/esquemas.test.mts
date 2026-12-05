import { describe, expect, it } from 'vitest';
import { cuerpoLogin, cuerpoRegistro, esquemaLogin, esquemaRecuperar, esquemaRegistro, esquemaRestablecer } from '../esquemas';

const rutas = (r: { success: boolean; error?: { issues: { path: (string | number)[] }[] } }) => (r.success ? [] : r.error!.issues.map((i) => i.path.join('.')));

describe('login', () => {
  const base = { email: 'ana@example.test', password: 'x' };

  it('acepta correo y contraseña válidos', () => {
    expect(esquemaLogin.safeParse(base).success).toBe(true);
  });

  it('exige correo válido y contraseña', () => {
    expect(rutas(esquemaLogin.safeParse({ email: 'ana', password: '' }))).toEqual(['email', 'password']);
  });

  it('el cuerpo recorta el correo', () => {
    expect(cuerpoLogin({ ...base, email: ' ana@example.test ' })).toEqual({ email: 'ana@example.test', password: 'x' });
  });
});

describe('registro y contraseñas', () => {
  const registro = { name: 'Ana Quispe', email: 'ana@example.test', password: 'Clave-segura1', password_confirmation: 'Clave-segura1', terms: true };

  it('acepta un registro completo y envía terms como «1»', () => {
    expect(esquemaRegistro.safeParse(registro).success).toBe(true);
    expect(cuerpoRegistro(registro).terms).toBe('1');
  });

  it('marca la política, la confirmación y el aviso de privacidad', () => {
    const r = esquemaRegistro.safeParse({ ...registro, password: 'corta', terms: false });
    expect(rutas(r).sort()).toEqual(['password', 'password_confirmation', 'terms']);
  });

  it('restablecer y recuperar validan lo suyo', () => {
    expect(rutas(esquemaRestablecer.safeParse({ password: 'Clave-segura1', password_confirmation: 'otra' }))).toEqual(['password_confirmation']);
    expect(rutas(esquemaRecuperar.safeParse({ email: 'no-es-correo' }))).toEqual(['email']);
  });
});
