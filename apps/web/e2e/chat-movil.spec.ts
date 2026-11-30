import { expect, test, type Page } from '@playwright/test';
import { esMovil } from './ayudas';

/**
 * Chat público en pantallas táctiles y estrechas: el teclado no debe tapar las respuestas y los estilos propios del
 * chat no deben pisar a los que ocultan o reducen elementos. La respuesta del asistente se simula en el navegador.
 * El proyecto «movil» es táctil; el teclado real de un teléfono no se puede comprobar aquí, solo dónde queda el foco.
 */
// No es la frase genérica de las alternativas, que se muestra como encabezado y no dentro de la tarjeta.
const MOTIVO = 'Coincide con lo que buscas.';
const TARJETA = {
  id: 'cat_curso_publicacion_1', tipo: 'curso', titulo: 'Matemática', descripcion: 'Resumen de Matemática.',
  url: '/educacion/cursos', imagen: null, accion: 'Ver información', motivo: MOTIVO,
};

const campo = (page: Page) => page.getByLabel('Escribe tu consulta');
const panel = (page: Page) => page.getByRole('dialog', { name: 'Asistente Horus' });
const botonAbrir = (page: Page) => page.getByRole('button', { name: 'Abrir chat con el asistente Horus' });
const focoEnElPanel = (page: Page) => page.evaluate(() => document.getElementById('horus-chat-panel')?.contains(document.activeElement) ?? false);
const tamano = (page: Page, selector: string) =>
  page.locator(selector).last().evaluate((el) => {
    const caja = el.getBoundingClientRect();
    return { ancho: Math.round(caja.width), alto: Math.round(caja.height) };
  });

async function responder(page: Page) {
  await expect(page.getByText('Estas son las opciones.').first()).toBeVisible();
  await expect(page.locator('.hc-thinking')).toHaveCount(0);
  // El foco, si el chat lo moviera al terminar, ya se habría movido.
  await page.waitForTimeout(300);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/chat', async (ruta) => {
    await new Promise((listo) => setTimeout(listo, 200));
    await ruta.fulfill({ json: { respuesta: 'Estas son las opciones.', tarjetas: [TARJETA] } });
  });
  await page.goto('/');
  await expect(async () => {
    await botonAbrir(page).click({ timeout: 2000 });
    await expect(campo(page)).toBeVisible({ timeout: 2000 });
  }).toPass();
  // El chat mueve el foco poco después de abrir.
  await page.waitForTimeout(400);
});

test('al abrir, en táctil el campo no se activa solo y el foco queda en el chat', async ({ page }, info) => {
  if (esMovil(info)) {
    await expect(campo(page)).not.toBeFocused();
    expect(await focoEnElPanel(page)).toBe(true);
  } else {
    await expect(campo(page)).toBeFocused();
  }
});

for (const forma of ['el botón', 'la tecla Enter'] as const) {
  test(`al enviar con ${forma} y recibir la respuesta, en táctil el campo no se vuelve a activar`, async ({ page }, info) => {
    await campo(page).fill('¿Qué cursos ofrecen?');
    if (forma === 'el botón') await page.getByRole('button', { name: 'Enviar consulta' }).click();
    else await campo(page).press('Enter');

    // Mientras espera, el teclado ya debe haberse cerrado.
    if (esMovil(info)) await expect(campo(page)).not.toBeFocused();
    await responder(page);

    if (esMovil(info)) {
      await expect(campo(page)).not.toBeFocused();
      expect(await focoEnElPanel(page)).toBe(true);
    } else {
      await expect(campo(page)).toBeFocused();
    }
  });
}

test('al tocar un botón sugerido, el foco sigue dentro del chat y Escape lo cierra', async ({ page }) => {
  await page.getByRole('button', { name: 'Ver horarios de los cursos' }).click();
  await responder(page);
  expect(await focoEnElPanel(page)).toBe(true);

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(botonAbrir(page)).toBeFocused();
});

test('Mayús+Tab desde el propio panel no saca el foco del chat', async ({ page }, info) => {
  test.skip(!esMovil(info), 'Solo en el teléfono el panel cubre la página y es modal.');
  await page.locator('#horus-chat-panel').evaluate((el: HTMLElement) => el.focus());
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await focoEnElPanel(page)).toBe(true);
});

test('el botón para ampliar solo aparece en pantallas anchas', async ({ page }, info) => {
  const ampliar = page.getByRole('button', { name: 'Ampliar ancho del chat' });
  if (esMovil(info)) {
    await expect(ampliar).toHaveCount(0);
  } else {
    await expect(ampliar).toBeVisible();
    await ampliar.click();
    await expect.poll(() => panel(page).evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(620);
  }
});

test('el avatar de cada mensaje mide lo mismo en móvil y en escritorio', async ({ page }) => {
  expect(await tamano(page, '.hc-message-avatar')).toEqual({ ancho: 24, alto: 24 });
  // El retrato de la cabecera sigue siendo mayor que el avatar de los mensajes.
  expect((await tamano(page, '.hc-mark .hc-robot-portrait')).ancho).toBeGreaterThan(24);
});

test('el motivo de una tarjeta se ve más pequeño que la descripción y separado de ella', async ({ page }) => {
  await campo(page).fill('quiero aprender cocina');
  await page.getByRole('button', { name: 'Enviar consulta' }).click();
  await responder(page);

  const motivo = page.getByRole('region', { name: 'Matemática', exact: true }).locator('p', { hasText: MOTIVO });
  await expect(motivo).toHaveCSS('font-size', '12px');
  await expect(motivo).toHaveCSS('margin-bottom', '8px');
});

test('en táctil la letra del campo es de 16 px, también en una tableta', async ({ page }, info) => {
  test.skip(!esMovil(info), 'Solo importa en táctil: Safari amplía la página con letra menor.');
  await expect(campo(page)).toHaveCSS('font-size', '16px');
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(campo(page)).toHaveCSS('font-size', '16px');
});
