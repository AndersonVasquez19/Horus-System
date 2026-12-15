import { expect, test } from '@playwright/test';
import { abrir, capturar } from './ayudas';

/**
 * Reportes: gráficos calculados con el `resumen` que entrega Laravel, paginación por lotes y botones de exportación.
 * El servidor falso devuelve cifras fijas (ver `reporte()` en `mock-laravel.mjs`).
 */
test.describe('Gráficos por tipo de reporte', () => {
  test('cobranza: avance de cobro con el porcentaje y las cifras como texto', async ({ page }, info) => {
    await abrir(page, '/admin/academico/reportes?tipo=cobranza');
    const grafico = page.getByRole('figure').filter({ hasText: 'Avance de cobro' });

    // 350 cobrados de 500 facturados.
    await expect(grafico.getByText('70 % cobrado')).toBeVisible();
    await expect(grafico.getByText(/Cobrado:/)).toContainText('350');
    await expect(grafico.getByText(/Saldo pendiente:/)).toContainText('150');
    // La barra se describe con texto: no hay información que dependa solo del color.
    await expect(grafico.getByRole('img')).toHaveAttribute('aria-label', /Cobrado 70 %.*Saldo pendiente 30 %/);
    await capturar(page, info, 'reporte-cobranza');
  });

  test('matrículas no tiene gráfico: el backend no entrega datos para uno útil', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes');
    await expect(page.getByRole('figure')).toHaveCount(0);
  });
});

test.describe('Paginación por lotes', () => {
  test('el reporte avisa que la tabla es un lote', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes?tipo=cobranza');
    const paginacion = page.getByRole('navigation', { name: 'Paginación' });
    await expect(paginacion.getByText('Página 1 de 2')).toBeVisible();
    await expect(page.getByRole('table', { name: /lote 1 de 2/ })).toBeVisible();
  });

  test('los listados normales siguen diciendo «Página»', async ({ page }) => {
    await abrir(page, '/admin/academico/estudiantes');
    await expect(page.getByRole('navigation', { name: 'Paginación' }).getByText('Página 1 de 2')).toBeVisible();
  });
});

test.describe('Botones de exportación', () => {
  test('cada formato tiene su botón, con nombre visible', async ({ page }, info) => {
    await abrir(page, '/admin/academico/reportes');
    for (const nombre of ['Excel', 'PDF']) {
      const boton = page.getByRole('button', { name: nombre, exact: true });
      await expect(boton).toBeVisible();
      // Sin `aria-label` propio: el nombre accesible es el texto visible (WCAG 2.5.3).
      await expect(boton).not.toHaveAttribute('aria-label', /.+/);
    }
    // Con un solo lote no se ofrece «PDF lote».
    await expect(page.getByRole('button', { name: 'PDF lote' })).toHaveCount(0);
    await capturar(page, info, 'botones-exportar');
  });

  test('el reporte de pagos ofrece Excel y un único PDF', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes?tipo=cobranza');
    await expect(page.getByRole('button', { name: 'Excel', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'PDF', exact: true })).toBeVisible();
  });

  test('«Vista previa» sigue visible junto a las exportaciones', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes');
    await expect(page.getByRole('button', { name: 'Vista previa' })).toBeVisible();
  });
});

test.describe('Tipos de reporte', () => {
  test('las pestañas cambian de tipo y conservan «pagos» en la dirección', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes');
    const tipos = page.getByRole('navigation', { name: 'Tipo de reporte' });
    await expect(tipos.getByRole('link', { name: 'Matrículas' })).toHaveAttribute('aria-current', 'page');
    await tipos.getByRole('link', { name: 'Pagos' }).click();
    await expect(page).toHaveURL(/\/admin\/academico\/reportes\?tipo=pagos$/);
    await expect(tipos.getByRole('link', { name: 'Pagos' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('row').filter({ hasText: 'Ana Quispe Rojas' }).getByText('Parcial', { exact: true })).toBeVisible();
  });

  test('un reporte tabular toma las columnas del servidor, con estado y enlace en la primera celda', async ({ page }, info) => {
    await abrir(page, '/admin/academico/reportes?tipo=certificados');
    await expect(page.getByRole('columnheader', { name: 'Emisión' })).toBeVisible();
    const emitido = page.getByRole('row').filter({ hasText: 'HORUS-2026-0001' });
    await expect(emitido.getByRole('link', { name: 'HORUS-2026-0001' })).toBeVisible();
    await expect(emitido.getByText('Emitido', { exact: true })).toBeVisible();
    // Sin enlace, el código va como texto.
    const anulado = page.getByRole('row').filter({ hasText: 'HORUS-2026-0002' });
    await expect(anulado.getByRole('link')).toHaveCount(0);
    await expect(anulado.getByText('Anulado', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Resumen del reporte' }).getByText('Anulados')).toBeVisible();
    await capturar(page, info, 'reporte-certificados');
  });

  test('el filtro de estado sale del tipo y se ve como ficha quitable', async ({ page }) => {
    await abrir(page, '/admin/academico/reportes?tipo=pagos&estado=parcial');
    await expect(page.getByText('Estado: Parcial')).toBeVisible();
    // La ficha conserva el tipo al quitarse.
    await page.getByRole('link', { name: /Quitar.*Estado: Parcial/ }).click();
    await expect(page).toHaveURL(/\/admin\/academico\/reportes\?tipo=pagos$/);
  });
});
