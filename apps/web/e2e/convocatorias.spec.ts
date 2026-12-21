import { expect, test } from '@playwright/test';
import { abrir, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

const CONVOCATORIA = '11111111-1111-4111-8111-111111111111';

test.describe('Eliminar una convocatoria', () => {
  test('desde el menú de la fila pide confirmación y envía la revisión', async ({ page }) => {
    await abrir(page, '/admin/academico/convocatorias');
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para convocatoria CNV-2026-0001' }));
    await expect(page.getByRole('menuitem')).toHaveText(['Abrir convocatoria', 'Ver curso', 'Matricular', 'Copiar código', 'Eliminar convocatoria']);
    await page.getByRole('menuitem', { name: 'Eliminar convocatoria' }).click();

    const dialogo = page.getByRole('dialog', { name: '¿Eliminar la convocatoria CNV-2026-0001?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('matrículas vigentes', { exact: false })).toBeVisible();

    await limpiarPeticiones(page);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toBeHidden();
    expect((await peticiones(page)).filter((p) => p.metodo === 'DELETE')).toHaveLength(0);

    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para convocatoria CNV-2026-0001' }));
    await page.getByRole('menuitem', { name: 'Eliminar convocatoria' }).click();
    await page.getByRole('dialog', { name: '¿Eliminar la convocatoria CNV-2026-0001?' }).getByRole('button', { name: 'Eliminar' }).click();
    // La primera petición a la ruta del servidor la compila en frío (servidor de desarrollo): margen amplio.
    await expect(page.getByText('La convocatoria se eliminó correctamente.')).toBeVisible({ timeout: 45_000 });
    const envio = (await peticiones(page)).find((p) => p.metodo === 'DELETE');
    expect(envio?.ruta).toBe(`academico/convocatorias/${CONVOCATORIA}`);
    expect(envio?.cuerpo).toEqual({ _revision: 'r1' });
  });

  test('desde la ficha está en «Más acciones», al final y como acción peligrosa, y vuelve al listado', async ({ page }) => {
    await abrir(page, `/admin/academico/convocatorias/${CONVOCATORIA}`);
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones de la convocatoria' }));
    const items = page.getByRole('menuitem');
    await expect(items.last()).toHaveText('Eliminar convocatoria');
    await items.last().click();
    await page.getByRole('dialog', { name: '¿Eliminar la convocatoria CNV-2026-0001?' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page).toHaveURL(/\/admin\/academico\/convocatorias$/, { timeout: 45_000 });
  });
});
