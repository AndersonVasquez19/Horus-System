import { describe, expect, it } from 'vitest';
import { crearEsquemaCuenta, cuerpoCuenta } from '../esquemas';
import { describirNavegador } from '../navegador';

const CORREO = 'admin@example.test';
const cuenta = { name: 'Ana Quispe', email: CORREO, password: '', password_confirmation: '', current_password: '' };
const errores = (r: { success: boolean; error?: { issues: { path: (string | number)[] }[] } }) => (r.success ? [] : r.error!.issues.map((i) => i.path.join('.')));

describe('crearEsquemaCuenta', () => {
  it('cambiar solo el nombre no pide la contraseña actual', () => {
    expect(crearEsquemaCuenta(CORREO).safeParse(cuenta).success).toBe(true);
  });

  it('cambiar el correo (sin distinguir mayúsculas) exige la contraseña actual', () => {
    expect(crearEsquemaCuenta(CORREO).safeParse({ ...cuenta, email: 'ADMIN@example.test' }).success).toBe(true);
    expect(errores(crearEsquemaCuenta(CORREO).safeParse({ ...cuenta, email: 'otro@example.test' }))).toEqual(['current_password']);
  });

  it('la nueva contraseña cumple la política y coincide con su confirmación', () => {
    const r = crearEsquemaCuenta(CORREO).safeParse({ ...cuenta, password: 'corta', password_confirmation: 'otra', current_password: 'x' });
    expect(errores(r)).toEqual(['password', 'password_confirmation']);
  });

  it('el cuerpo omite las contraseñas vacías y recorta el nombre', () => {
    expect(cuerpoCuenta({ ...cuenta, name: '  Ana  ' })).toEqual({ name: 'Ana', email: CORREO });
  });
});

describe('navegador', () => {
  it('resume el User-Agent', () => {
    expect(describirNavegador('Mozilla/5.0 (Windows NT 10.0; Win64; Win64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe('Google Chrome · Windows');
    expect(describirNavegador('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe('Google Chrome · Windows');
    expect(describirNavegador(null)).toBe('Navegador desconocido');
  });
});
