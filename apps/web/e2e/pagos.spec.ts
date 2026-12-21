import { expect, test } from '@playwright/test';
import { abrir, limpiarPeticiones, peticiones } from './ayudas';

/*
 * Informe de evaluación del 20/12/2026: en «Anular pago», un motivo frecuente ejecutaba la acción al instante (falla 2) y
 * el certificado de la matrícula quedaba vigente sin aviso (falla 4).
 */
test.describe('Anular un pago', () => {
  test('un motivo frecuente solo rellena el campo y el certificado se puede anular a la vez', async ({ page }) => {
    await abrir(page, '/admin/academico/matriculas/1');
    await page.getByRole('button', { name: 'Anular pago' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Anular pago' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('Esta matrícula tiene el certificado HORUS-2026-0001')).toBeVisible();
    const casilla = dialogo.getByRole('checkbox', { name: /Anular también el certificado/ });
    await expect(casilla).toBeChecked();

    await limpiarPeticiones(page);
    await dialogo.getByRole('button', { name: 'Pago duplicado por error operativo' }).click();
    await expect(dialogo.getByRole('textbox', { name: 'Motivo' })).toHaveValue('Pago duplicado por error operativo');
    await expect(dialogo).toBeVisible();
    expect((await peticiones(page)).filter((p) => p.metodo === 'POST')).toHaveLength(0);

    await casilla.uncheck();
    await casilla.check();
    await dialogo.getByRole('button', { name: 'Anular pago' }).click();
    await expect(dialogo).toBeHidden();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST' && p.ruta.endsWith('/reversar'));
    expect(envio?.cuerpo).toEqual({ motivo: 'Pago duplicado por error operativo', anular_certificado: true });
  });

  test('sin marcar la casilla el pago se anula y el certificado no se toca', async ({ page }) => {
    await abrir(page, '/admin/academico/matriculas/1');
    await page.getByRole('button', { name: 'Anular pago' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Anular pago' });
    await dialogo.getByRole('checkbox', { name: /Anular también el certificado/ }).uncheck();
    await dialogo.getByRole('textbox', { name: 'Motivo' }).fill('Monto confirmado incorrecto');
    await limpiarPeticiones(page);
    await dialogo.getByRole('button', { name: 'Anular pago' }).click();
    await expect(dialogo).toBeHidden();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST' && p.ruta.endsWith('/reversar'));
    expect(envio?.cuerpo).toEqual({ motivo: 'Monto confirmado incorrecto', anular_certificado: false });
  });
});
