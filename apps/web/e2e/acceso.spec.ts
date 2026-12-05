import { expect, test, type Page } from '@playwright/test';
import { API, capturar, type Peticion } from './ayudas';

test.use({ storageState: { cookies: [], origins: [] } });

/** Las páginas de acceso no tienen `#contenido-panel`: se espera al H1 y a la hidratación del formulario. */
async function abrirAcceso(page: Page, ruta: string, titulo: string) {
  await page.goto(ruta);
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
  await page.waitForFunction(() => {
    const boton = document.querySelector('form button[type="submit"]');
    return boton !== null && Object.keys(boton).some((clave) => clave.startsWith('__reactFiber'));
  });
}

async function limpiar(page: Page) {
  await page.request.delete(`${API}/__peticiones`);
}

async function envios(page: Page, ruta: string): Promise<Peticion[]> {
  const todas: Peticion[] = await (await page.request.get(`${API}/__peticiones`)).json();
  return todas.filter((p) => p.ruta === ruta);
}

test.describe('Inicio de sesión', () => {
  test('valida en el navegador sin llamar a Laravel', async ({ page }, info) => {
    await abrirAcceso(page, '/login', 'Inicia sesión');
    await capturar(page, info, 'acceso-login');
    await limpiar(page);
    await page.getByRole('button', { name: 'Entrar al panel' }).click();
    await expect(page.getByText('Ingresa un correo electrónico válido.')).toBeVisible();
    await expect(page.getByText('Ingresa tu contraseña.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Correo electrónico' })).toBeFocused();
    expect(await envios(page, 'auth/login')).toEqual([]);
  });

  test('credenciales incorrectas muestran el aviso y vacían la contraseña', async ({ page }) => {
    await abrirAcceso(page, '/login', 'Inicia sesión');
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('ana@example.test');
    await page.getByLabel(/^Contraseña/).fill('Incorrecta1');
    await page.getByRole('button', { name: 'Entrar al panel' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Estas credenciales no coinciden' })).toBeVisible();
    await expect(page.getByLabel(/^Contraseña/)).toHaveValue('');
  });

  test('si la cuenta tiene 2FA pide el código y lo envía; cambiar el correo lo retira', async ({ page }) => {
    await abrirAcceso(page, '/login', 'Inicia sesión');
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('dosfa@example.test');
    await page.getByLabel(/^Contraseña/).fill('Clave-correcta1');
    await page.getByRole('button', { name: 'Entrar al panel' }).click();

    const codigo = page.getByRole('textbox', { name: /Código de verificación/ });
    await expect(codigo).toBeVisible();
    await expect(page.getByText('Ingresa tu código TOTP o un código de recuperación.')).toBeVisible();
    // El aviso general no repite el error que ya muestra el campo.
    await expect(page.getByText('Ingresa el código de verificación en dos pasos.')).toHaveCount(0);
    await expect(page.getByLabel(/^Contraseña/)).toHaveValue('Clave-correcta1');

    await limpiar(page);
    await codigo.fill('123456');
    await page.getByRole('button', { name: 'Entrar al panel' }).click();
    await expect.poll(async () => (await envios(page, 'auth/login'))[0]?.cuerpo).toEqual({ email: 'dosfa@example.test', password: 'Clave-correcta1', codigo_2fa: '123456' });

    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('otra@example.test');
    await expect(codigo).toHaveCount(0);
  });
});

test.describe('Registro', () => {
  test('marca la política, la confirmación y el aviso de privacidad sin enviar', async ({ page }, info) => {
    await abrirAcceso(page, '/registro', 'Crea tu cuenta');
    await capturar(page, info, 'acceso-registro');
    await limpiar(page);
    await page.getByRole('textbox', { name: 'Nombre completo' }).fill('Ana Quispe');
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('ana@example.test');
    await page.locator('input[name="password"]').fill('corta');
    await page.locator('input[name="password_confirmation"]').fill('otra');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('La contraseña debe tener al menos 10 caracteres.')).toBeVisible();
    await expect(page.getByText('La confirmación de la contraseña no coincide.')).toBeVisible();
    await expect(page.getByText('Debes aceptar el aviso de privacidad para crear tu cuenta.')).toBeVisible();
    expect(await envios(page, 'auth/registro')).toEqual([]);
  });

  test('un correo duplicado cae en su campo y conserva lo escrito; uno nuevo confirma la cuenta', async ({ page }) => {
    await abrirAcceso(page, '/registro', 'Crea tu cuenta');
    await page.getByRole('textbox', { name: 'Nombre completo' }).fill('Ana Quispe');
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('existe@example.test');
    await page.locator('input[name="password"]').fill('Clave-segura1');
    await page.locator('input[name="password_confirmation"]').fill('Clave-segura1');
    await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('Este correo ya está registrado.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Correo electrónico' })).toBeFocused();
    await expect(page.locator('input[name="password"]')).toHaveValue('Clave-segura1');

    await limpiar(page);
    await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('nueva@example.test');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('Tu cuenta se creó. Un administrador debe habilitar tu acceso.')).toBeVisible();
    expect((await envios(page, 'auth/registro'))[0]?.cuerpo).toEqual({ name: 'Ana Quispe', email: 'nueva@example.test', password: 'Clave-segura1', password_confirmation: 'Clave-segura1', terms: '1' });
  });
});

test('recuperar contraseña confirma el envío del enlace', async ({ page }, info) => {
  await abrirAcceso(page, '/recuperar-contrasena', 'Restablece tu contraseña');
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(' ana@example.test ');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByText(/te enviamos un enlace/)).toBeVisible();
  expect((await envios(page, 'auth/contrasena/solicitar')).at(-1)?.cuerpo).toEqual({ email: 'ana@example.test' });
  await capturar(page, info, 'acceso-recuperar');
});

test.describe('Restablecer contraseña', () => {
  test('sin enlace pide uno nuevo', async ({ page }) => {
    await page.goto('/restablecer-contrasena');
    await expect(page.getByText('El enlace de recuperación no es válido o está incompleto.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Solicitar un enlace nuevo' })).toBeVisible();
  });

  test('lee el enlace del fragmento, lo quita de la barra y guarda la contraseña', async ({ page }) => {
    await page.goto('/restablecer-contrasena#token=token-valido&email=ana%40example.test');
    await expect(page.getByText('ana@example.test')).toBeVisible();
    await expect(page).toHaveURL(/\/restablecer-contrasena$/);
    await page.locator('input[name="password"]').fill('Clave-segura1');
    await page.locator('input[name="password_confirmation"]').fill('Clave-segura1');
    await page.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Tu contraseña se actualizó. Ya puedes iniciar sesión.')).toBeVisible();
  });

  test('un token rechazado por Laravel lleva a pedir un enlace nuevo', async ({ page }) => {
    await page.goto('/restablecer-contrasena#token=vencido&email=ana%40example.test');
    await page.locator('input[name="password"]').fill('Clave-segura1');
    await page.locator('input[name="password_confirmation"]').fill('Clave-segura1');
    await page.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('El enlace de recuperación venció o ya se usó.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Solicitar un enlace nuevo' })).toBeVisible();
  });
});
