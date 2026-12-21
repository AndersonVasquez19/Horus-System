import { expect, test } from '@playwright/test';
import { abrir, capturar, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

const USUARIOS = '/admin/academico/usuarios';
const menuUsuario = (email: string) => ({ name: `Más acciones para usuario ${email}` });

test.describe('Usuarios', () => {
  test('el listado muestra roles y estado, con vistas de suspendidas y de baja', async ({ page }, info) => {
    await abrir(page, USUARIOS);
    await expect(page.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
    const fila = page.getByRole('row').filter({ hasText: 'coordinadora@horus.test' });
    await expect(fila.getByText('Coordinador', { exact: true })).toBeVisible();
    await expect(fila.getByText('Clave temporal')).toBeVisible();
    await expect(fila.getByText('Activo', { exact: true })).toBeVisible();
    await expect(page.getByText(/Correo verificado|Sin verificar/)).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'secretaria@horus.test' }).getByText('Suspendido')).toBeVisible();
    await expect(page.getByText('retirada@horus.test')).toHaveCount(0);
    await capturar(page, info, 'usuarios-listado');

    await page.getByRole('link', { name: 'Dadas de baja' }).click();
    await expect(page).toHaveURL(/eliminados=1/);
    await expect(page.getByRole('row').filter({ hasText: 'retirada@horus.test' }).getByText('Dado de baja')).toBeVisible();
    await pulsarBotonDeMenu(page.getByRole('button', menuUsuario('retirada@horus.test')));
    await expect(page.getByRole('menuitem')).toHaveText(['Restaurar cuenta', 'Ver actividad']);
    await page.keyboard.press('Escape');

    await page.getByRole('link', { name: 'Suspendidas' }).click();
    await expect(page).toHaveURL(/estado=suspendido/);
    await expect(page.getByText('coordinadora@horus.test')).toHaveCount(0);
    await pulsarBotonDeMenu(page.getByRole('button', menuUsuario('secretaria@horus.test')));
    await expect(page.getByRole('menuitem', { name: 'Reactivar cuenta' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Suspender cuenta' })).toHaveCount(0);
  });

  test('el menú deja las acciones destructivas al final', async ({ page }, info) => {
    await abrir(page, USUARIOS);
    await pulsarBotonDeMenu(page.getByRole('button', menuUsuario('coordinadora@horus.test')));
    await expect(page.getByRole('menuitem')).toHaveText([
      'Editar',
      'Ver actividad',
      'Cerrar sesiones activas',
      'Suspender cuenta',
      'Dar de baja',
    ]);
    await capturar(page, info, 'usuarios-menu-fila');
  });

  test('«Suspender cuenta» valida los días antes de enviar', async ({ page }) => {
    await abrir(page, USUARIOS);
    await pulsarBotonDeMenu(page.getByRole('button', menuUsuario('coordinadora@horus.test')));
    await page.getByRole('menuitem', { name: 'Suspender cuenta' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Suspender cuenta' });
    await limpiarPeticiones(page);

    await dialogo.getByLabel(/^Días de suspensión/).fill('0');
    await dialogo.getByRole('button', { name: 'Suspender cuenta' }).click();
    await expect(dialogo.getByText('Indica un número entero de días entre 1 y 3650.')).toBeVisible();
    expect(await peticiones(page)).toEqual([]);

    await dialogo.getByLabel(/^Días de suspensión/).fill('15');
    await dialogo.getByLabel('Motivo (opcional)').fill(' Licencia ');
    await dialogo.getByRole('button', { name: 'Suspender cuenta' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Cuenta suspendida por 15 día(s).')).toBeVisible();
    const envio = (await peticiones(page)).find((p) => p.metodo === 'POST');
    expect(envio?.ruta).toBe('compartido/usuarios/2/suspender');
    expect(envio?.cuerpo).toEqual({ dias: 15, motivo: 'Licencia' });
  });
});

test.describe('Roles', () => {
  test('cada rol muestra su tipo, sus permisos y un menú propio', async ({ page }, info) => {
    await abrir(page, '/admin/academico/roles');
    await expect(page.getByRole('heading', { level: 1, name: 'Roles y permisos' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Administrador' })).toBeVisible();
    await capturar(page, info, 'roles');

    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para rol Administrador' }));
    await expect(page.getByRole('menuitem', { name: 'Eliminar' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await pulsarBotonDeMenu(page.getByRole('button', { name: /^Más acciones para rol caja$/i }));
    await expect(page.getByRole('menuitem').last()).toHaveText('Eliminar');
  });
});

test.describe('Historial de actividad', () => {
  test('lista quién hizo qué, enlaza la entidad y filtra con los atajos', async ({ page }, info) => {
    await abrir(page, '/admin/academico/auditoria');
    await expect(page.getByRole('heading', { level: 1, name: 'Historial de actividad' })).toBeVisible();
    const fila = page.getByRole('row').filter({ hasText: 'Estado: pendiente → pagada' });
    await expect(fila.getByRole('link', { name: 'n.º 1' })).toHaveAttribute('href', '/admin/academico/matriculas/1');
    await capturar(page, info, 'auditoria');

    const atajos = page.getByRole('navigation', { name: 'Atajos del historial' });
    await atajos.getByRole('link', { name: 'Accesos fallidos' }).click();
    await expect(page).toHaveURL(/accion=login_failed/);
    await expect(atajos.getByRole('link', { name: 'Accesos fallidos' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Acción: Acceso fallido')).toBeVisible();
    await expect(page.getByText('Estado: pendiente → pagada')).toHaveCount(0);
  });
});
