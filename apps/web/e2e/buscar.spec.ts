import { expect, test } from '@playwright/test';
import { abrir, capturar } from './ayudas';

const BUSCAR = '/admin/academico/buscar';

test.describe('Página «Buscar»', () => {
  test('pide al menos dos caracteres antes de buscar', async ({ page }) => {
    await abrir(page, `${BUSCAR}?q=a`);
    await expect(page.getByText('Escribe al menos 2 caracteres para buscar.')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: /^Buscar por DNI/ })).toHaveValue('a');
  });

  test('agrupa los resultados, incluidas las convocatorias, y cada uno lleva a su ficha', async ({ page }, info) => {
    await abrir(page, BUSCAR);
    await page.getByRole('searchbox', { name: /^Buscar por DNI/ }).fill('Ana');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page).toHaveURL(`${BUSCAR}?q=Ana`);

    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Estudiantes', 'Convocatorias', 'Certificados']);
    const convocatorias = page.getByRole('region', { name: 'Convocatorias' });
    await expect(convocatorias.getByRole('link', { name: /CNV-2026-0001/ })).toHaveAttribute('href', '/admin/academico/convocatorias/11111111-1111-4111-8111-111111111111');
    await expect(page.getByRole('link', { name: 'Ver todos en Estudiantes' })).toHaveAttribute('href', '/admin/academico/estudiantes?busqueda=Ana');
    await capturar(page, info, 'buscar-resultados');

    await page.getByRole('link', { name: /Quispe Rojas, Ana/ }).click();
    await expect(page.getByRole('dialog', { name: 'Ficha del estudiante' })).toBeVisible();
  });

  test('sin coincidencias lo explica', async ({ page }) => {
    await abrir(page, `${BUSCAR}?q=nadie`);
    await expect(page.getByText('Nada coincide con «nadie»')).toBeVisible();
  });
});
