import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

test.describe('Notificaciones', () => {
  test('distingue las sin leer, las marca y filtra por vista', async ({ page }, info) => {
    await abrir(page, '/admin/academico/notificaciones');
    await expect(page.getByRole('heading', { level: 1, name: 'Notificaciones' })).toBeVisible();
    await expect(page.getByText('1 aviso sin leer.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver matrícula' })).toHaveAttribute('href', '/admin/academico/matriculas/1');
    await capturar(page, info, 'notificaciones');

    await limpiarPeticiones(page);
    await page.getByRole('button', { name: 'Marcar como leída: Nueva matrícula registrada' }).click();
    await expect.poll(async () => (await peticiones(page)).some((p) => p.ruta === 'compartido/notificaciones/1/leida')).toBe(true);

    await page.getByRole('link', { name: 'Leídas' }).click();
    await expect(page).toHaveURL(/estado=leidas/);
    await expect(page.getByText('Cuota por vencer')).toBeVisible();
    await expect(page.getByText('Nueva matrícula registrada')).toHaveCount(0);
  });
});

test.describe('Aprobaciones', () => {
  test('cada solicitud muestra estado, referencia enlazada e historial', async ({ page }, info) => {
    // Sin alcance la bandeja abre en «Para mí»; la rechazada está en «Todas».
    await abrir(page, '/admin/academico/aprobaciones?alcance=todas');
    await expect(page.getByRole('heading', { level: 1, name: 'Aprobaciones internas' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'MAT-1' })).toHaveAttribute('href', '/admin/academico/matriculas/1');
    await expect(page.getByText('Motivo de rechazo: No hay aulas libres ese día.')).toBeVisible();
    await page.getByText(/Historial de decisiones/).click();
    await expect(page.getByRole('list', { name: 'Historial de decisiones' }).getByText('Solicitud registrada')).toBeVisible();
    await capturar(page, info, 'aprobaciones');

    await page.getByRole('link', { name: 'Mías' }).click();
    await expect(page).toHaveURL(/alcance=mias/);
    await expect(page.getByText('Compra de tóner')).toHaveCount(0);
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para la solicitud Cambio de aula' }));
    await expect(page.getByRole('menuitem')).toHaveText(['Reabrir solicitud']);
  });

  test('«Rechazar» exige motivo y envía el texto recortado', async ({ page }) => {
    await abrir(page, '/admin/academico/aprobaciones');
    await page.getByRole('button', { name: 'Rechazar', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: 'Rechazar solicitud' });
    await limpiarPeticiones(page);
    await dialogo.getByRole('button', { name: 'Rechazar' }).click();
    await expect(dialogo.getByText('El motivo debe tener entre 3 y 1000 caracteres.')).toBeVisible();
    expect(await peticiones(page)).toEqual([]);

    await dialogo.getByLabel(/^Motivo del rechazo/).fill('  Fuera de presupuesto  ');
    await dialogo.getByRole('button', { name: 'Rechazar' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Solicitud rechazada.')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST');
    expect(envio?.ruta).toBe('compartido/aprobaciones/1/rechazar');
    expect(envio?.cuerpo).toEqual({ motivo: 'Fuera de presupuesto' });
  });
});
