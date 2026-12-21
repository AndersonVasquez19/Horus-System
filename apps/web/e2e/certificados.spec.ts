import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

const LISTADO = '/admin/academico/certificados';
const menu = (codigo: string) => ({ name: `Más acciones para certificado ${codigo}` });

test.describe('Certificados', () => {
  test('el listado muestra código, estudiante, curso y estado, con vistas por estado', async ({ page }, info) => {
    await abrir(page, LISTADO);
    await expect(page.getByRole('heading', { level: 1, name: 'Certificados' })).toBeVisible();
    const fila = page.getByRole('row').filter({ hasText: 'HORUS-2026-0002' });
    await expect(fila.getByText('Anulado', { exact: true })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'HORUS-2026-0003' }).getByRole('link', { name: 'Matrícula #3' })).toBeVisible();
    await capturar(page, info, 'certificados-listado');

    await page.getByRole('link', { name: 'Anulados' }).click();
    await expect(page).toHaveURL(/estado=anulado/);
    await expect(page.getByRole('button', menu('HORUS-2026-0002'))).toBeVisible();
    await expect(page.getByRole('button', menu('HORUS-2026-0001'))).toHaveCount(0);
  });

  test('el menú ⋯ reúne las acciones, con Anular al final; un anulado cambia Anular por Eliminar', async ({ page }, info) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', menu('HORUS-2026-0001')));
    await expect(page.getByRole('menuitem')).toHaveText(['Descargar PDF', 'Enviar por correo', 'Copiar código', 'Anular']);
    await capturar(page, info, 'certificados-menu-fila');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem')).toHaveCount(0);

    await pulsarBotonDeMenu(page.getByRole('button', menu('HORUS-2026-0002')));
    await expect(page.getByRole('menuitem')).toHaveText(['Descargar PDF', 'Reenviar aviso de anulación', 'Copiar código', 'Eliminar']);
  });

  test('«Anular» no pide motivo y anula con un solo paso', async ({ page }) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', menu('HORUS-2026-0001')));
    await page.getByRole('menuitem', { name: 'Anular' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Anular certificado HORUS-2026-0001' });
    await expect(dialogo.getByRole('textbox')).toHaveCount(0);
    await limpiarPeticiones(page);

    await dialogo.getByRole('button', { name: 'Anular certificado' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Certificado anulado.')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST');
    expect(envio?.ruta).toBe('academico/certificados/cccccccc-cccc-4ccc-8ccc-000000000001/anular');
    expect(envio?.cuerpo).toEqual({});
  });

  test('«Eliminar» un certificado anulado llega a Laravel con DELETE', async ({ page }) => {
    await abrir(page, `${LISTADO}?estado=anulado`);
    await pulsarBotonDeMenu(page.getByRole('button', menu('HORUS-2026-0002')));
    await page.getByRole('menuitem', { name: 'Eliminar' }).click();
    await limpiarPeticiones(page);
    await page.getByRole('dialog').getByRole('button', { name: /Eliminar/ }).click();
    await expect(page.getByText('El certificado HORUS-2026-0002 se eliminó.')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'DELETE');
    expect(envio?.ruta).toMatch(/^academico\/certificados\/[0-9a-f-]{36}$/);
  });

  test('sin coincidencias lo explica y ofrece limpiar los filtros', async ({ page }) => {
    await abrir(page, `${LISTADO}?busqueda=nadie`);
    await expect(page.getByText('Ningún certificado coincide con los filtros')).toBeVisible();
    await expect(page.getByText('Búsqueda: nadie')).toBeVisible();
    await page.getByRole('status').getByRole('link', { name: 'Limpiar filtros' }).click();
    await expect(page).toHaveURL(LISTADO);
    await expect(page.getByRole('button', menu('HORUS-2026-0001'))).toBeVisible();
  });
});
