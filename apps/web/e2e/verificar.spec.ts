import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { capturar } from './ayudas';

/**
 * Página pública de verificación de certificados (`/verificar/{código}`): sus cuatro estados, que no cargue la barra, el pie
 * ni el chat del sitio, el formulario «verificar otro código» y la accesibilidad. Laravel es el falso de `mock-laravel.mjs`.
 */
test.use({ storageState: { cookies: [], origins: [] } });

async function abrirVerificacion(page: Page, codigo: string) {
  await page.goto(`/verificar/${codigo}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('Verificación de certificados', () => {
  test('válido: sello, código, iniciales, curso, duración, edición y fecha', async ({ page }, info) => {
    await abrirVerificacion(page, 'HORUS-2026-0001');
    await expect(page.getByRole('heading', { level: 1, name: 'Certificado válido' })).toBeVisible();
    const tarjeta = page.getByRole('status');
    await expect(tarjeta.getByText('HORUS-2026-0001')).toBeVisible();
    await expect(tarjeta.getByText('A. P. C.')).toBeVisible();
    await expect(tarjeta.getByText('Excel Empresarial')).toBeVisible();
    await expect(tarjeta.getByText('40 horas')).toBeVisible();
    await expect(tarjeta.getByText('ED-2026-01')).toBeVisible();
    await expect(tarjeta.getByText('20 de diciembre de 2026')).toBeVisible();
    await capturar(page, info, 'verificar-valido');
  });

  test('anulado: dice que ya no tiene validez y no muestra motivo', async ({ page }, info) => {
    await abrirVerificacion(page, 'HORUS-2026-0002');
    await expect(page.getByRole('heading', { level: 1, name: 'Certificado anulado' })).toBeVisible();
    await expect(page.getByText('Este certificado ya no tiene validez.')).toBeVisible();
    await expect(page.getByText(/motivo/i)).toHaveCount(0);
    await capturar(page, info, 'verificar-anulado');
  });

  test('código inexistente: no encontrado, con ayuda y contacto', async ({ page }, info) => {
    await abrirVerificacion(page, 'HORUS-2026-9999');
    await expect(page.getByRole('heading', { level: 1, name: 'No encontramos este certificado' })).toBeVisible();
    await expect(page.getByText('HORUS-AAAA-NNNN')).toBeVisible();
    await expect(page.getByRole('link', { name: /horusgroupcajamarca@gmail\.com/ })).toBeVisible();
    await capturar(page, info, 'verificar-no-encontrado');
  });

  test('código mal formado: no consulta a Laravel y dice que no existe', async ({ page }) => {
    await abrirVerificacion(page, 'ab');
    await expect(page.getByRole('heading', { level: 1, name: 'No encontramos este certificado' })).toBeVisible();
  });

  test('servicio caído: no dice que el certificado no existe y ofrece reintentar', async ({ page }, info) => {
    await abrirVerificacion(page, 'HORUS-2026-0500');
    await expect(page.getByRole('heading', { level: 1, name: 'No pudimos consultar ahora' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reintentar' })).toHaveAttribute('href', '/verificar/HORUS-2026-0500');
    await capturar(page, info, 'verificar-no-disponible');
  });

  test('es una página aparte: sin barra, pie ni chat del sitio, y sin indexar', async ({ page }) => {
    await abrirVerificacion(page, 'HORUS-2026-0001');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByText('Educación', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /asistente|chat/i })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('verificar otro código: normaliza y navega; un formato inválido avisa', async ({ page }) => {
    await abrirVerificacion(page, 'HORUS-2026-0001');
    const campo = page.getByLabel('Verificar otro código');
    await campo.fill('abc');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page.locator('p[role="alert"]')).toContainText('Escribe el código completo');

    await campo.fill(' horus-2026-0002 ');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page).toHaveURL(/\/verificar\/HORUS-2026-0002$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Certificado anulado' })).toBeVisible();
  });

  for (const [nombre, codigo] of [['válido', 'HORUS-2026-0001'], ['anulado', 'HORUS-2026-0002'], ['no encontrado', 'HORUS-2026-9999'], ['no disponible', 'HORUS-2026-0500']] as const) {
    test(`accesibilidad (axe): ${nombre}`, async ({ page }) => {
      await abrirVerificacion(page, codigo);
      const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const graves = resultado.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
      expect(graves, graves.join('\n')).toEqual([]);
    });
  }
});
