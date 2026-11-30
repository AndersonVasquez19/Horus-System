import { expect, test, type Page } from '@playwright/test';
import { abrir, capturar, esMovil, pulsarBotonDeMenu } from './ayudas';

const LISTADO = '/admin/academico/cursos';

const ficha = (page: Page) => page.getByRole('dialog', { name: 'Ficha del curso' });

async function abrirPrimerCurso(page: Page, consulta = '') {
  await abrir(page, `${LISTADO}${consulta}`);
  await page.getByRole('link', { name: 'Ver el curso CUR-001' }).click();
  await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
}

test.describe('Ficha del curso en un modal', () => {
  test('cada fila tiene solo «Ver», que abre la ficha ordenada sobre el listado', async ({ page }, info) => {
    await abrir(page, LISTADO);
    const fila = page.getByRole('row').filter({ hasText: 'CUR-001' });
    await expect(fila.getByRole('link', { name: 'Ver el curso CUR-001' })).toBeVisible();
    await expect(fila.getByRole('button')).toHaveCount(0);
    await expect(fila.getByRole('link', { name: 'Ediciones' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Ver el curso CUR-001' }).click();
    const dialogo = ficha(page);
    await expect(dialogo.getByText('Curso de prueba 1', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\?ver=1$/);
    for (const nombre of ['Nueva edición', 'Matricular', 'Editar', 'Duplicar', 'Copiar informes']) {
      await expect(dialogo.getByRole('button', { name: nombre })).toBeVisible();
    }
    // Archivar queda apartado, dentro de «Más».
    await expect(dialogo.getByRole('button', { name: 'Archivar' })).toHaveCount(0);
    await expect(dialogo.getByRole('tab')).toHaveText([/^Resumen/, /^Estudiantes/, /^Ediciones/, /^Publicación web/, /^Historial/]);
    await capturar(page, info, 'ficha-curso-resumen');

    await dialogo.getByRole('tab', { name: /^Ediciones/ }).click();
    await expect(dialogo.getByRole('link', { name: 'CNV-2026-0001' })).toBeVisible();
    await capturar(page, info, 'ficha-curso-ediciones');
    await dialogo.getByRole('tab', { name: /^Estudiantes/ }).click();
    await expect(dialogo.getByRole('link', { name: 'Ana Quispe Rojas' })).toBeVisible();
  });

  test('cerrar conserva los filtros, y Atrás también cierra', async ({ page }) => {
    await abrirPrimerCurso(page, '?busqueda=Curso&per_page=50');
    await expect(page).toHaveURL(/busqueda=Curso&per_page=50&ver=1/);

    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(ficha(page)).toBeHidden();
    await expect(page).toHaveURL(`${LISTADO}?busqueda=Curso&per_page=50`);

    await page.getByRole('link', { name: 'Ver el curso CUR-001' }).click();
    await expect(ficha(page)).toBeVisible();
    await page.goBack();
    await expect(ficha(page)).toBeHidden();
  });

  test('un formulario encima: escribir en él no ensucia la ficha y Escape cierra solo el de arriba', async ({ page }) => {
    await abrirPrimerCurso(page);
    await ficha(page).getByRole('button', { name: 'Editar' }).click();
    const editar = page.getByRole('dialog', { name: 'Editar curso' });
    await expect(editar).toBeVisible();

    await editar.getByLabel(/^Nombre/).fill('Otro nombre');
    await page.keyboard.press('Escape');
    // El aviso de cambios sin guardar es del formulario, no de la ficha.
    await expect(editar.getByText('Tienes cambios sin guardar')).toBeVisible();
    await editar.getByRole('button', { name: 'Descartar' }).click();
    await expect(editar).toBeHidden();
    await expect(ficha(page)).toBeVisible();

    // La ficha sigue limpia: se cierra sin preguntar.
    await page.keyboard.press('Escape');
    await expect(ficha(page)).toBeHidden();
  });

  test('Escape en el menú «Más» no cierra la ficha', async ({ page }) => {
    await abrirPrimerCurso(page);
    await pulsarBotonDeMenu(ficha(page).getByRole('button', { name: 'Más' }));
    await expect(page.getByRole('menuitem', { name: 'Archivar curso' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem', { name: 'Archivar curso' })).toBeHidden();
    await expect(ficha(page)).toBeVisible();
  });

  test('al seguir un enlace de la ficha, la página de destino queda utilizable', async ({ page }) => {
    await abrirPrimerCurso(page);
    await ficha(page).getByRole('tab', { name: /^Estudiantes/ }).click();
    await ficha(page).getByRole('link', { name: 'Ver todas las matrículas del curso' }).click();
    await expect(page).toHaveURL(/\/admin\/academico\/matriculas\?curso_id=1/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Si quedara un modal oculto abierto, la página sería inerte y no se podría escribir ni pulsar.
    const buscador = page.getByRole('searchbox').first();
    await buscador.click({ timeout: 5000 });
    await expect(buscador).toBeFocused();
  });

  test('la dirección antigua del curso abre la ficha, con la pestaña pedida', async ({ page }) => {
    await abrir(page, `${LISTADO}/1?pestana=publicacion`);
    await expect(page).toHaveURL(`${LISTADO}?ver=1&pestana=publicacion`);
    await expect(ficha(page).getByRole('tab', { name: 'Publicación web' })).toHaveAttribute('aria-selected', 'true');
  });

  test('un curso que no existe se explica dentro del modal, sin romper el listado', async ({ page }) => {
    await abrir(page, `${LISTADO}?ver=abc`);
    await expect(ficha(page).getByText('El curso no existe')).toBeVisible();
    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('link', { name: 'Ver el curso CUR-001' })).toBeVisible();
  });

  test('en móvil la ficha ocupa toda la pantalla y no se desborda', async ({ page }, info) => {
    test.skip(!esMovil(info), 'Comprobación propia de la vista móvil.');
    await abrirPrimerCurso(page);
    const caja = await ficha(page).boundingBox();
    expect(Math.round(caja?.width ?? 0)).toBe(360);
    expect(Math.round(caja?.height ?? 0)).toBe(740);
    const desborde = await ficha(page).locator('[data-cuerpo-dialogo]').evaluate((n) => n.scrollWidth - n.clientWidth);
    expect(desborde).toBeLessThanOrEqual(0);
    await capturar(page, info, 'ficha-curso-movil');
  });
});
