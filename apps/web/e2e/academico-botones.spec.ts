import { expect, test } from '@playwright/test';
import { abrir, pulsarBotonDeMenu } from './ayudas';

const CONVOCATORIA = '11111111-1111-4111-8111-111111111111';

test.describe('«Matricular» desde la convocatoria', () => {
  test('la ficha ofrece «Matricular» y abre el alta con la convocatoria elegida', async ({ page }) => {
    await abrir(page, `/admin/academico/convocatorias/${CONVOCATORIA}`);
    await page.getByRole('link', { name: 'Matricular' }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/academico/matriculas\\?.*pre_convocatoria=${CONVOCATORIA}`), { timeout: 45_000 });
    await expect(page.getByRole('dialog', { name: 'Nueva matrícula' })).toBeVisible();
  });

  test('el menú de la fila también la ofrece', async ({ page }) => {
    await abrir(page, '/admin/academico/convocatorias');
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para convocatoria CNV-2026-0001' }));
    await expect(page.getByRole('menuitem', { name: 'Matricular' })).toHaveAttribute('href', /convocatoria=/);
  });
});

test.describe('Listados de Matrículas y Estudiantes', () => {
  test('Matrículas filtra por fecha y ordena', async ({ page }) => {
    await abrir(page, '/admin/academico/matriculas?desde=2026-11-01&hasta=2026-11-30');
    await page.getByRole('button', { name: /^Filtros/ }).click();
    await expect(page.getByLabel('Ordenar por')).toBeVisible();
    await expect(page.getByLabel('Matrícula desde')).toHaveValue('2026-11-01');
    await expect(page.getByLabel('Matrícula hasta')).toHaveValue('2026-11-30');
  });

  test('el menú de fila de una matrícula suma «Registrar pago» y «Emitir certificado»', async ({ page }) => {
    await abrir(page, '/admin/academico/matriculas');
    await pulsarBotonDeMenu(page.getByRole('button', { name: /^Más acciones para matrícula #/ }).first());
    await expect(page.getByRole('menuitem', { name: 'Emitir certificado' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Registrar pago' })).toHaveAttribute('href', /#titulo-pagos$/);
  });

  test('Estudiantes tiene las vistas Todos / Activos / Inactivos / Ocultos', async ({ page }) => {
    await abrir(page, '/admin/academico/estudiantes');
    const vistas = page.getByRole('navigation', { name: 'Vistas de estudiantes' });
    for (const nombre of ['Todos', 'Activos', 'Inactivos', 'Ocultos (antiguos)']) {
      await expect(vistas.getByRole('link', { name: nombre, exact: true })).toBeVisible();
    }
    await vistas.getByRole('link', { name: 'Activos', exact: true }).click();
    await expect(page).toHaveURL(/estado=activo/);
  });
});
