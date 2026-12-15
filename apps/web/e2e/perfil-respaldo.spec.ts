import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones } from './ayudas';

test.describe('Mi perfil', () => {
  test('muestra la cuenta y las sesiones', async ({ page }, info) => {
    await abrir(page, '/admin/academico/perfil');
    await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Administrador de prueba');
    await expect(page.getByText('Google Chrome · Windows')).toBeVisible();
    await expect(page.getByText('Esta sesión')).toBeVisible();
    await capturar(page, info, 'perfil');
  });

  test('cambiar el correo pide la contraseña actual y no envía nada sin ella', async ({ page }) => {
    await abrir(page, '/admin/academico/perfil');
    const cuenta = page.getByRole('region', { name: 'Datos de la cuenta' });
    await expect(cuenta.getByLabel(/^Contraseña actual/)).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('nuevo@example.test');
    await expect(cuenta.getByLabel(/^Contraseña actual/)).toBeVisible();

    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Escribe tu contraseña actual para cambiar el correo o la contraseña.')).toBeVisible();
    expect(await peticiones(page)).toEqual([]);

    await cuenta.getByLabel(/^Contraseña actual/).fill('Clave-correcta1');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Tu perfil se actualizó correctamente.')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'PUT');
    expect(envio?.cuerpo).toEqual({ name: 'Administrador de prueba', email: 'nuevo@example.test', current_password: 'Clave-correcta1' });
  });

  test('cerrar otra sesión pide la contraseña y muestra el error de Laravel en el campo', async ({ page }) => {
    await abrir(page, '/admin/academico/perfil');
    await page.getByRole('button', { name: /^Cerrar la sesión de Safari/ }).click();
    const confirmar = page.getByRole('form', { name: 'Confirmar cierre de sesión' });
    await confirmar.getByLabel(/^Contraseña actual/).fill('incorrecta');
    await confirmar.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(confirmar.getByText('La contraseña actual no es correcta.')).toBeVisible();
    await confirmar.getByLabel(/^Contraseña actual/).fill('Clave-correcta1');
    await confirmar.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page.getByText('Sesión cerrada.')).toBeVisible();
    expect((await peticiones(page)).some((p) => p.ruta === 'compartido/perfil/sesiones/b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2/cerrar')).toBe(true);
  });
});
