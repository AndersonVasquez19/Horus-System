import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones } from './ayudas';

test.describe('Mi perfil', () => {
  test('muestra cuenta, sesiones, preferencias y 2FA', async ({ page }, info) => {
    await abrir(page, '/admin/academico/perfil');
    await expect(page.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Administrador de prueba');
    await expect(page.getByText('Google Chrome · Windows')).toBeVisible();
    await expect(page.getByText('Esta sesión')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Verificación en dos pasos (2FA)' }).getByText('Inactiva')).toBeVisible();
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

  test('WhatsApp exige teléfono y consentimiento antes de guardar', async ({ page }) => {
    await abrir(page, '/admin/academico/perfil');
    await page.getByRole('checkbox', { name: 'WhatsApp' }).check();
    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Guardar preferencias' }).click();
    await expect(page.getByText('Registra tu número de teléfono para recibir avisos por WhatsApp.')).toBeVisible();
    await expect(page.getByText(/Debes autorizar expresamente/)).toBeVisible();
    expect(await peticiones(page)).toEqual([]);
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

  test('configurar 2FA muestra la clave y pide un código de 6 dígitos', async ({ page }) => {
    await abrir(page, '/admin/academico/perfil');
    await page.getByLabel(/^Contraseña actual para configurar 2FA/).fill('Clave-correcta1');
    await page.getByRole('button', { name: 'Configurar 2FA' }).click();
    await expect(page.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
    await page.getByRole('button', { name: 'Activar 2FA' }).click();
    await expect(page.getByText('El código debe tener exactamente 6 dígitos.')).toBeVisible();
  });
});

test.describe('Exportar datos', () => {
  test('agrupa las tablas, muestra salud, copias e historial y envía la selección', async ({ page }, info) => {
    await abrir(page, '/admin/academico/respaldo');
    await expect(page.getByRole('heading', { level: 1, name: 'Exportar datos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Salud del sistema' }).getByText('Atención', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descargar la copia del 04/12/2026 03:00' })).toBeVisible();
    await expect(page.getByText('3 tablas')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Matrículas eliminadas' })).toHaveAttribute('href', '/admin/academico/matriculas?eliminados=1');
    await capturar(page, info, 'respaldo');

    await page.getByRole('group', { name: 'Paquetes rápidos' }).getByRole('button', { name: 'Ninguna' }).click();
    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Descargar datos (0)' }).click();
    await expect(page.getByText('Selecciona al menos una sección para descargar.')).toBeVisible();
    expect(await peticiones(page)).toEqual([]);

    await page.getByRole('group', { name: 'Paquetes rápidos' }).getByRole('button', { name: 'Solo Académico' }).click();
    await page.getByRole('button', { name: 'Descargar datos (1)' }).click();
    await expect
      .poll(async () => (await peticiones(page)).find((p) => p.ruta === 'compartido/respaldo/exportar')?.consulta.tablas)
      .toBe('estudiantes');
  });
});
