import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones } from './ayudas';

/** Probador del asistente virtual y su historial. El servidor falso responde «Respuesta de prueba a: <mensaje>». */
test.describe('Resumen y conversaciones del asistente', () => {
  test('el resumen abre por omisión y las pestañas llevan a cada sección', async ({ page }, info) => {
    await abrir(page, '/admin/academico/asistente');
    const pestanas = page.getByRole('navigation', { name: 'Secciones del asistente' });
    await expect(pestanas.getByRole('link', { name: 'Resumen' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: '¿Sobre qué preguntan?' })).toBeVisible();
    await expect(page.getByText('3 de 41 consultas con tema')).toBeVisible();
    await expect(page.getByRole('log')).toHaveCount(0);
    await capturar(page, info, 'asistente-resumen');

    await pestanas.getByRole('link', { name: 'Conversaciones' }).click();
    await expect(page.getByRole('heading', { name: 'Visitante 7F3A' })).toBeVisible();
  });

  test('el resumen muestra hasta dónde llegan y lleva a las conversaciones de esa etapa', async ({ page }) => {
    await abrir(page, '/admin/academico/asistente');
    const fila = page.getByRole('link', { name: /Quieren matricularse/ });
    await expect(fila).toContainText('19%');
    await fila.click();
    await expect(page).toHaveURL(/vista=conversaciones&etapa=matricula/);
    await expect(page.getByText(/^Etapa: /)).toBeVisible();
  });

  test('cada tarjeta dice su etapa y de qué trató sin abrirla', async ({ page }) => {
    await abrir(page, '/admin/academico/asistente?vista=conversaciones');
    const tarjeta = page.locator('details').filter({ has: page.getByRole('heading', { name: 'Visitante 7F3A' }) });
    const cabecera = tarjeta.locator('summary');
    await expect(cabecera.getByText('Quiere matricularse')).toBeVisible();
    await expect(cabecera.getByText('Abrió WhatsApp')).toBeVisible();
    await expect(cabecera.getByText(/Para matricularte sigue estos pasos/)).toBeVisible();
    const otra = page.locator('summary').filter({ hasText: 'Visitante B21C' });
    await expect(otra.getByText('Contingencia', { exact: true })).toBeVisible();
    await expect(otra.getByText('Privacidad', { exact: true })).toBeVisible();
  });

  test('cada conversación se abre como un chat, sin repetir el texto omitido', async ({ page }, info) => {
    await abrir(page, '/admin/academico/asistente?vista=conversaciones');
    await expect(page.getByText('contenido omitido')).toHaveCount(0);
    const tarjeta = page.locator('details').filter({ has: page.getByRole('heading', { name: 'Visitante 7F3A' }) });
    await expect(tarjeta.getByText('Visitante consultó').first()).toBeHidden();

    await tarjeta.getByRole('heading', { name: 'Visitante 7F3A' }).click();
    await expect(tarjeta.getByText('Visitante consultó').first()).toBeVisible();
    await expect(tarjeta.getByText('Ver completo')).toBeVisible();
    await expect(tarjeta.getByText('Escríbenos: enlace de WhatsApp.')).toBeVisible();
    await expect(tarjeta.getByText(/wa\.me/)).toHaveCount(0);

    const bloqueada = page.locator('details').filter({ has: page.getByRole('heading', { name: 'Visitante B21C' }) });
    await bloqueada.getByRole('heading', { name: 'Visitante B21C' }).click();
    await expect(bloqueada.getByText('Bloqueada por privacidad')).toBeVisible();
    await expect(bloqueada.locator('ol').getByText('Contingencia', { exact: true })).toBeVisible();
    await capturar(page, info, 'asistente-conversaciones');
  });

  test('la página no se desplaza en horizontal', async ({ page }) => {
    for (const vista of ['', '?vista=conversaciones', '?vista=probar']) {
      await abrir(page, `/admin/academico/asistente${vista}`);
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, vista).toBeLessThanOrEqual(0);
    }
  });
});
