import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

const UUID = '00000000-0000-4000-8000-000000000001';

test.describe('Libro de reclamaciones', () => {
  test('muestra el libro sin tarjetas de cifras, el menú de cada hoja y filtra por estado', async ({ page }, info) => {
    await abrir(page, '/admin/academico/reclamaciones');
    await expect(page.getByRole('heading', { level: 1, name: 'Libro de reclamaciones' })).toBeVisible();
    await expect(page.getByText('LRV-PRUEBA-001')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Vistas del libro' }).getByRole('link', { name: 'Reclamaciones', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: '2026-000001' })).toHaveAttribute('href', `/admin/academico/reclamaciones/${UUID}`);
    await capturar(page, info, 'reclamaciones');

    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para reclamación 2026-000001' }));
    await expect(page.getByRole('menuitem')).toHaveText(['Ver expediente', 'Vista imprimible', 'Copiar n.º de hoja']);
    await page.keyboard.press('Escape');

    await expect(page.getByRole('region', { name: 'Cifras del libro' })).toHaveCount(0);

    await abrir(page, '/admin/academico/reclamaciones?estado=abierto');
    await expect(page.getByRole('link', { name: '2026-000002' })).toHaveCount(0);
  });

  test('asigna responsable en lote a los casos abiertos seleccionados', async ({ page }) => {
    await abrir(page, '/admin/academico/reclamaciones');
    await page.getByRole('checkbox', { name: 'Seleccionar 2026-000001' }).check();
    await page.getByLabel('Responsable para la asignación en lote').click();
    await page.getByRole('option', { name: 'Coordinadora Ficticia' }).click();
    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Asignar responsable' }).click();
    await expect(page.getByText('1 caso(s) asignado(s).')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST');
    expect(envio?.ruta).toBe('compartido/reclamaciones/asignar-lote');
    expect(envio?.cuerpo).toEqual({ identificadores: [UUID], responsable_id: 2 });
  });

  test('la vista de mensajes conserva la pestaña y lista los mensajes de contacto', async ({ page }) => {
    await abrir(page, '/admin/academico/reclamaciones?vista=mensajes');
    await expect(page.getByRole('navigation', { name: 'Vistas del libro' }).getByRole('link', { name: /Mensajes de contacto/ })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Consulta sintética sobre un curso.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Contactar a Persona Ficticia' })).toBeVisible();
  });
});

test.describe('Expediente de reclamación', () => {
  test('muestra etapas, avisos, envíos y el triage interno', async ({ page }, info) => {
    await abrir(page, `/admin/academico/reclamaciones/${UUID}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Hoja N.º 2026-000001' })).toBeVisible();
    const etapas = page.getByRole('list', { name: 'Etapas del expediente' });
    await expect(etapas.locator('[aria-current="step"]')).toHaveText(/Recibida/);
    await expect(etapas.getByText('Por asignar')).toBeVisible();
    await expect(page.getByText(/El plazo legal de respuesta está por vencer/)).toBeVisible();
    await expect(page.getByText('El envío de correos del libro está apagado', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Operaciones de gestión' })).toBeVisible();
    // Con una sola operación de resolución se muestra el formulario, sin pestañas.
    await expect(page.getByRole('heading', { name: 'Resolución formal' })).toBeVisible();
    await capturar(page, info, 'reclamacion-expediente');
  });

  test('la nota interna exige texto y envía la operación al expediente', async ({ page }) => {
    await abrir(page, `/admin/academico/reclamaciones/${UUID}`);
    await page.getByRole('tablist', { name: 'Operaciones de gestión' }).getByRole('tab', { name: 'Nota interna' }).click();
    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Agregar nota interna' }).click();
    await expect(page.getByText('Escribe una nota antes de guardar.')).toBeVisible();
    expect(await peticiones(page)).toEqual([]);

    await page.getByRole('textbox', { name: 'Nota interna' }).fill('  Llamar el lunes.  ');
    await page.getByRole('button', { name: 'Agregar nota interna' }).click();
    await expect(page.getByText('Nota interna registrada.')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST');
    expect(envio?.ruta).toBe(`compartido/reclamaciones/${UUID}/gestion`);
    expect(envio?.cuerpo).toEqual({ operacion: 'nota', nota: 'Llamar el lunes.' });
  });

  test('un identificador que no es UUID no consulta la API', async ({ page }) => {
    await limpiarPeticiones(page);
    await abrir(page, '/admin/academico/reclamaciones/no-existe');
    await expect(page.getByText('La reclamación no existe')).toBeVisible();
    // Solo cuenta el identificador inválido: el refresco que dejó la prueba anterior puede llegar tarde al registro.
    expect((await peticiones(page)).filter((p) => p.ruta.includes('no-existe'))).toEqual([]);
  });
});

test('la hoja imprimible muestra el texto oficial y el botón de imprimir', async ({ page }, info) => {
  await abrir(page, `/admin/academico/reclamaciones/${UUID}/hoja`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hoja de reclamación 2026-000001' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Hoja de Reclamación N.º 2026-000001' })).toBeVisible();
  await expect(page.locator('[data-hoja-oficial]')).toContainText('Consumidor Ficticio');
  await expect(page.getByRole('button', { name: 'Imprimir' })).toBeVisible();
  await capturar(page, info, 'reclamacion-hoja');
});
