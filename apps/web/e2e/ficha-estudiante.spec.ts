import { expect, test, type Page } from '@playwright/test';
import { abrir, capturar, esMovil, pulsarBotonDeMenu } from './ayudas';

const LISTADO = '/admin/academico/estudiantes';
const VER_PRIMERO = { name: 'Ver al estudiante 70000001' };

const ficha = (page: Page) => page.getByRole('dialog', { name: 'Ficha del estudiante' });

async function abrirPrimero(page: Page, consulta = '') {
  await abrir(page, `${LISTADO}${consulta}`);
  await page.getByRole('link', VER_PRIMERO).click();
  await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
}

test.describe('Ficha del estudiante en un modal', () => {
  test('cada fila tiene solo «Ver», que abre la ficha ordenada y sin notas internas', async ({ page }, info) => {
    await abrir(page, LISTADO);
    await expect(page.getByRole('table').getByRole('link', { name: /^Matricular/ })).toHaveCount(0);
    await page.getByRole('link', VER_PRIMERO).click();
    const dialogo = ficha(page);
    await expect(page).toHaveURL(/\?ver=1$/);
    await expect(dialogo.getByRole('tab')).toHaveText([/^Resumen/, /^Matrículas/, /^Certificados/, /^Historial/]);
    for (const nombre of ['Matricular', 'Historial PDF', 'Editar', 'Más']) {
      await expect(dialogo.getByRole('button', { name: nombre })).toBeVisible();
    }
    // Eliminar queda apartado, dentro de «Más».
    await expect(dialogo.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await expect(dialogo.getByText(/Notas internas|nota interna/i)).toHaveCount(0);
    await capturar(page, info, 'ficha-estudiante-resumen');

    await dialogo.getByRole('tab', { name: /^Matrículas/ }).click();
    await expect(dialogo.getByRole('link', { name: 'Gestión de pequeños negocios' })).toBeVisible();
    await expect(dialogo.getByText(/Pagado S\/\s?390/).filter({ visible: true })).toBeInViewport();
    await expect(dialogo.getByText(/Debe S\/\s?150/).filter({ visible: true })).toBeInViewport();
    await expect(dialogo.getByText('Pendiente', { exact: true }).filter({ visible: true })).toBeInViewport({ ratio: 1 });
    await capturar(page, info, 'ficha-estudiante-matriculas');
    await dialogo.getByRole('tab', { name: /^Certificados/ }).click();
    await expect(dialogo.getByText('Todavía no tiene certificados')).toBeVisible();
    await capturar(page, info, 'ficha-estudiante-certificados');
    await dialogo.getByRole('tab', { name: /^Historial/ }).click();
    await capturar(page, info, 'ficha-estudiante-historial');
  });

  test('marca los datos que hoy no se aceptarían, y «Corregir» abre la edición encima', async ({ page }) => {
    await abrirPrimero(page);
    await expect(ficha(page).getByText('Revisar', { exact: true })).toHaveCount(2);
    // Con un teléfono inválido no hay botón de WhatsApp.
    await expect(ficha(page).getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);

    await ficha(page).getByRole('button', { name: 'Corregir el teléfono' }).click();
    const editar = page.getByRole('dialog', { name: 'Editar estudiante' });
    await expect(editar.getByLabel(/^Teléfono/)).toHaveValue('93812883');
    await page.keyboard.press('Escape');
    await expect(editar).toBeHidden();
    await expect(ficha(page)).toBeVisible();
  });

  test('con datos válidos no hay marcas y sí WhatsApp', async ({ page }) => {
    await abrir(page, `${LISTADO}?ver=2`);
    await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
    await expect(ficha(page).getByText('Revisar', { exact: true })).toHaveCount(0);
    await expect(ficha(page).getByRole('link', { name: 'WhatsApp' }).first()).toBeVisible();
  });

  test('cerrar conserva los filtros, Atrás también cierra y Escape en «Más» no cierra la ficha', async ({ page }) => {
    await abrirPrimero(page, '?estado=activo&per_page=50');
    await pulsarBotonDeMenu(ficha(page).getByRole('button', { name: 'Más' }));
    await expect(page.getByRole('menuitem', { name: 'Eliminar estudiante' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem', { name: 'Eliminar estudiante' })).toBeHidden();
    await expect(ficha(page)).toBeVisible();

    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(ficha(page)).toBeHidden();
    await expect(page).toHaveURL(`${LISTADO}?estado=activo&per_page=50`);
    await page.getByRole('link', VER_PRIMERO).click();
    await expect(ficha(page)).toBeVisible();
    await page.goBack();
    await expect(ficha(page)).toBeHidden();
  });

  test('«Matricular» abre el formulario encima, sin salir del listado', async ({ page }, info) => {
    await abrirPrimero(page);
    await ficha(page).getByRole('button', { name: 'Matricular' }).click();
    const alta = page.getByRole('dialog', { name: 'Nueva matrícula' });
    await expect(alta).toBeVisible();
    // Al matricular se cobra: solo pago parcial (marcado) o completo, sin perder la fecha ni las observaciones.
    await expect(alta.getByRole('radio')).toHaveCount(2);
    await expect(alta.getByRole('radio', { name: /^Pago parcial/ })).toBeChecked();
    await expect(alta.getByRole('radio', { name: /^Pago completo/ })).not.toBeChecked();
    await expect(alta.getByText(/Dejar pendiente|Abono/i)).toHaveCount(0);
    await expect(alta.getByLabel(/^Fecha de matrícula/)).toBeVisible();
    await expect(alta.getByLabel(/^Observaciones/)).toBeVisible();
    await expect(alta.getByRole('button', { name: 'Registrar matrícula y pago' })).toBeVisible();
    await capturar(page, info, 'nueva-matricula-cobro');
    await expect(page).toHaveURL(/\/admin\/academico\/estudiantes\?ver=1$/);
  });

  test('la dirección antigua del estudiante abre la ficha', async ({ page }) => {
    await abrir(page, `${LISTADO}/2`);
    await expect(page).toHaveURL(`${LISTADO}?ver=2`);
    await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
  });

  test('un estudiante que no existe se explica dentro del modal', async ({ page }) => {
    await abrir(page, `${LISTADO}?ver=999`);
    await expect(ficha(page).getByText('El estudiante no existe')).toBeVisible();
  });

  test('en móvil ocupa toda la pantalla y ninguna pestaña desborda', async ({ page }, info) => {
    test.skip(!esMovil(info), 'Comprobación propia de la vista móvil.');
    await abrirPrimero(page);
    const caja = await ficha(page).boundingBox();
    expect(Math.round(caja?.width ?? 0)).toBe(360);
    const cuerpo = ficha(page).locator('[data-cuerpo-dialogo]');
    for (const nombre of ['Resumen', 'Matrículas', 'Certificados', 'Historial']) {
      await ficha(page).getByRole('tab', { name: new RegExp(`^${nombre}`) }).click();
      expect(await cuerpo.evaluate((n) => n.scrollWidth - n.clientWidth), nombre).toBeLessThanOrEqual(0);
    }
  });
});
