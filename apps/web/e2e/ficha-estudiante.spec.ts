import { expect, test, type Page } from '@playwright/test';
import { abrir, capturar, esMovil, pulsarBotonDeMenu } from './ayudas';

const LISTADO = '/admin/academico/estudiantes';
/** Estudiante 1 del mock (DNI 70000001): su nombre en la fila abre la ficha. */
const NOMBRE_PRIMERO = { name: 'Quispe Rojas, Ana', exact: true };
const MENU_PRIMERO = { name: 'Más acciones para estudiante 70000001' };

const ficha = (page: Page) => page.getByRole('dialog', { name: 'Ficha del estudiante' });

async function abrirPrimero(page: Page, consulta = '') {
  await abrir(page, `${LISTADO}${consulta}`);
  await page.getByRole('link', NOMBRE_PRIMERO).click();
  await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
}

test.describe('Ficha del estudiante en un modal', () => {
  test('el nombre abre la ficha, que es de solo lectura y sin notas internas', async ({ page }, info) => {
    await abrir(page, LISTADO);
    // En la fila solo hay el nombre y el menú ⋯: ninguna acción suelta.
    await expect(page.getByRole('table').getByRole('link', { name: /^Matricular/ })).toHaveCount(0);
    await page.getByRole('link', NOMBRE_PRIMERO).click();
    const dialogo = ficha(page);
    await expect(page).toHaveURL(/\?ver=1$/);
    await expect(dialogo.getByRole('tab')).toHaveText([/^Resumen/, /^Matrículas/, /^Certificados/, /^Historial/]);
    for (const nombre of ['Matricular', 'Editar', 'Eliminar']) {
      await expect(dialogo.getByRole('button', { name: nombre, exact: true })).toHaveCount(0);
    }
    await expect(dialogo.getByText(/Notas internas|nota interna/i)).toHaveCount(0);
    await capturar(page, info, 'ficha-estudiante-resumen');

    await dialogo.getByRole('tab', { name: /^Matrículas/ }).click();
    await expect(dialogo.getByRole('link', { name: 'Gestión de pequeños negocios' })).toBeVisible();
    await expect(dialogo.getByText(/Pagado S\/\s?390/).filter({ visible: true })).toBeVisible();
    await expect(dialogo.getByText(/Debe S\/\s?150/).filter({ visible: true })).toBeVisible();
    await expect(dialogo.getByText('Pendiente', { exact: true }).filter({ visible: true })).toBeVisible();
    await capturar(page, info, 'ficha-estudiante-matriculas');
    await dialogo.getByRole('tab', { name: /^Certificados/ }).click();
    await expect(dialogo.getByText('Todavía no tiene certificados')).toBeVisible();
    await dialogo.getByRole('tab', { name: /^Historial/ }).click();
    await expect(dialogo.getByRole('list', { name: 'Historial del estudiante' })).toBeVisible();
    await capturar(page, info, 'ficha-estudiante-historial');
  });

  test('el menú ⋯ de la fila reúne las acciones, con Eliminar al final', async ({ page }, info) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', MENU_PRIMERO));
    const items = page.getByRole('menuitem');
    await expect(items).toHaveText(['Editar', 'Ver ficha', 'Matricular', 'Historial académico (PDF)', 'Copiar DNI', 'Eliminar']);
    await capturar(page, info, 'estudiantes-menu-fila');
    await page.keyboard.press('Escape');
    await expect(items).toHaveCount(0);
  });

  test('marca los datos que hoy no se aceptarían', async ({ page }) => {
    await abrirPrimero(page);
    await expect(ficha(page).getByText('Revisar', { exact: true })).toHaveCount(2);
    // Con un teléfono inválido no hay botón de WhatsApp.
    await expect(ficha(page).getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);
  });

  test('con datos válidos no hay marcas y sí WhatsApp', async ({ page }) => {
    await abrir(page, `${LISTADO}?ver=2`);
    await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
    await expect(ficha(page).getByText('Revisar', { exact: true })).toHaveCount(0);
    await expect(ficha(page).getByRole('link', { name: 'WhatsApp' }).first()).toBeVisible();
  });

  test('cerrar conserva los filtros y Atrás también cierra', async ({ page }) => {
    await abrirPrimero(page, '?estado=activo&per_page=50');
    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(ficha(page)).toBeHidden();
    await expect(page).toHaveURL(`${LISTADO}?estado=activo&per_page=50`);
    await page.getByRole('link', NOMBRE_PRIMERO).click();
    await expect(ficha(page)).toBeVisible();
    await page.goBack();
    await expect(ficha(page)).toBeHidden();
  });

  test('«Editar» del menú abre el formulario con los datos del estudiante', async ({ page }) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', MENU_PRIMERO));
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    const editar = page.getByRole('dialog', { name: 'Editar estudiante' });
    await expect(editar.getByLabel(/^Teléfono/)).toHaveValue('93812883');
    await page.keyboard.press('Escape');
    await expect(editar).toBeHidden();
  });

  test('«Matricular» del menú abre el alta con el cobro', async ({ page }, info) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', MENU_PRIMERO));
    await page.getByRole('menuitem', { name: 'Matricular' }).click();
    const alta = page.getByRole('dialog', { name: 'Nueva matrícula' });
    await expect(alta).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/academico\/matriculas\?.*estudiante_id=1/);
    // Al matricular se cobra: solo pago parcial (marcado) o completo, sin perder la fecha ni las observaciones.
    await expect(alta.getByRole('radio')).toHaveCount(2);
    await expect(alta.getByRole('radio', { name: /^Pago parcial/ })).toBeChecked();
    await expect(alta.getByText(/Dejar pendiente|Abono/i)).toHaveCount(0);
    await expect(alta.getByLabel(/^Fecha de matrícula/)).toBeVisible();
    await expect(alta.getByLabel(/^Observaciones/)).toBeVisible();
    await capturar(page, info, 'nueva-matricula-cobro');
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
