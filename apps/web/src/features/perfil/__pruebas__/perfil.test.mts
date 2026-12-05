import { describe, expect, it } from 'vitest';
import { crearEsquemaCuenta, cuerpoCuenta, cuerpoPreferencias, esquemaDesactivar2fa, esquemaPreferencias, PREFERENCIAS_POR_DEFECTO } from '../esquemas';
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

describe('esquemaPreferencias', () => {
  const base = { ...PREFERENCIAS_POR_DEFECTO, telefono: '' };

  it('WhatsApp exige teléfono y consentimiento', () => {
    expect(errores(esquemaPreferencias.safeParse({ ...base, whatsapp: true }))).toEqual(['telefono', 'whatsapp_consentimiento']);
  });

  it('normaliza el teléfono y envía null si está vacío', () => {
    expect(cuerpoPreferencias({ ...base, telefono: '' }).telefono).toBeNull();
    expect(cuerpoPreferencias({ ...base, telefono: '+51 999 000 111' }).telefono).toMatch(/999000111$/);
  });
});

describe('2FA y navegador', () => {
  it('desactivar 2FA exige contraseña y un código válido', () => {
    expect(errores(esquemaDesactivar2fa.safeParse({ current_password: '', codigo: '12' }))).toEqual(['current_password', 'codigo']);
  });

  it('resume el User-Agent', () => {
    expect(describirNavegador('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe('Google Chrome · Windows');
    expect(describirNavegador(null)).toBe('Navegador desconocido');
  });
});
