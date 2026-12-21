import { expect, test, type Page } from '@playwright/test';
import { abrir, capturar, esMovil, limpiarPeticiones, peticiones, pulsarBotonDeMenu } from './ayudas';

const LISTADO = '/admin/academico/cursos';
const NOMBRE_PRIMERO = { name: 'Curso de prueba 1', exact: true };
const MENU_PRIMERO = { name: 'Más acciones para curso CUR-001' };

const ficha = (page: Page) => page.getByRole('dialog', { name: 'Ficha del curso' });

async function abrirPrimerCurso(page: Page, consulta = '') {
  await abrir(page, `${LISTADO}${consulta}`);
  await page.getByRole('link', NOMBRE_PRIMERO).click();
  await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
}

test.describe('Ficha del curso en un modal', () => {
  test('el nombre abre la ficha, de solo lectura, sobre el listado', async ({ page }, info) => {
    await abrir(page, LISTADO);
    const fila = page.getByRole('row').filter({ hasText: 'CUR-001' });
    // En la fila solo hay el nombre y el menú ⋯.
    await expect(fila.getByRole('button')).toHaveCount(1);
    await expect(fila.getByRole('button', MENU_PRIMERO)).toBeVisible();

    await page.getByRole('link', NOMBRE_PRIMERO).click();
    const dialogo = ficha(page);
    await expect(page).toHaveURL(/\?ver=1$/);
    await expect(dialogo.getByRole('tab')).toHaveText([/^Resumen/, /^Estudiantes/, /^Convocatorias/, /^Historial/]);
    await expect(dialogo.getByRole('button', { name: 'Copiar informes' })).toBeVisible();
    // El curso 1 se ve en la web: la ficha ofrece gestionar la publicación, verla y copiar el enlace del catálogo.
    await expect(dialogo.getByRole('link', { name: 'Gestionar publicación web' })).toHaveAttribute('href', `${LISTADO}/1/publicacion`);
    await expect(dialogo.getByRole('link', { name: 'Ver en la web' })).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Copiar enlace del catálogo' })).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Eliminar curso', exact: true })).toBeVisible();
    await capturar(page, info, 'ficha-curso-resumen');

    await dialogo.getByRole('tab', { name: /^Convocatorias/ }).click();
    await expect(dialogo.getByRole('link', { name: 'CNV-2026-0001' })).toBeVisible();
    await capturar(page, info, 'ficha-curso-convocatorias');
    await dialogo.getByRole('tab', { name: /^Estudiantes/ }).click();
    await expect(dialogo.getByRole('link', { name: 'Ana Quispe Rojas' })).toBeVisible();
  });

  test('el menú ⋯ de la fila reúne las acciones, con Eliminar al final', async ({ page }) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', MENU_PRIMERO));
    await expect(page.getByRole('menuitem')).toHaveText(['Editar', 'Ver ficha', 'Publicación web', 'Matricular', 'Ver convocatorias', 'Copiar código', 'Eliminar']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem')).toHaveCount(0);
  });

  test('«Editar»: escribir y pulsar Escape avisa de los cambios sin guardar', async ({ page }) => {
    await abrir(page, LISTADO);
    await pulsarBotonDeMenu(page.getByRole('button', MENU_PRIMERO));
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    const editar = page.getByRole('dialog', { name: 'Editar curso' });
    await expect(editar.getByLabel(/^Nombre/)).toHaveValue('Curso de prueba 1');

    await editar.getByLabel(/^Nombre/).fill('Otro nombre');
    await page.keyboard.press('Escape');
    await expect(editar.getByText('Tienes cambios sin guardar')).toBeVisible();
    await editar.getByRole('button', { name: 'Descartar' }).click();
    await expect(editar).toBeHidden();
  });

  test('cerrar conserva los filtros, y Atrás también cierra', async ({ page }) => {
    await abrirPrimerCurso(page, '?busqueda=Curso&per_page=50');
    await expect(page).toHaveURL(/busqueda=Curso&per_page=50&ver=1/);

    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(ficha(page)).toBeHidden();
    await expect(page).toHaveURL(`${LISTADO}?busqueda=Curso&per_page=50`);

    await page.getByRole('link', NOMBRE_PRIMERO).click();
    await expect(ficha(page)).toBeVisible();
    await page.goBack();
    await expect(ficha(page)).toBeHidden();
  });

  test('al seguir un enlace de la ficha, la página de destino queda utilizable', async ({ page }) => {
    await abrirPrimerCurso(page);
    await ficha(page).getByRole('tab', { name: /^Estudiantes/ }).click();
    await ficha(page).getByRole('link', { name: 'Ver matrículas' }).click();
    await expect(page).toHaveURL(/\/admin\/academico\/matriculas\?curso_id=1/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Si quedara un modal oculto abierto, la página sería inerte y no se podría escribir ni pulsar.
    const buscador = page.getByRole('searchbox').first();
    await buscador.click({ timeout: 5000 });
    await expect(buscador).toBeFocused();
  });

  test('la dirección antigua del curso abre la ficha, y la de publicación va a su página', async ({ page }) => {
    await abrir(page, `${LISTADO}/1`);
    await expect(page).toHaveURL(`${LISTADO}?ver=1`);
    await expect(ficha(page).getByRole('tab', { name: 'Resumen' })).toBeVisible();
    await abrir(page, `${LISTADO}/1?pestana=publicacion`);
    await expect(page).toHaveURL(`${LISTADO}/1/publicacion`);
    await expect(page.getByRole('heading', { level: 1, name: /^Publicación web/ })).toBeVisible();
  });

  test('un curso que no existe se explica dentro del modal, sin romper el listado', async ({ page }) => {
    await abrir(page, `${LISTADO}?ver=abc`);
    await expect(ficha(page).getByText('El curso no existe')).toBeVisible();
    await ficha(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('link', NOMBRE_PRIMERO)).toBeVisible();
  });

  test('el nombre y las pestañas quedan fijos, y el modal no cambia de alto', async ({ page }, info) => {
    await abrirPrimerCurso(page);
    const alto = async () => Math.round((await ficha(page).boundingBox())?.height ?? 0);
    const inicial = await alto();
    for (const [indice, nombre] of ['Estudiantes', 'Convocatorias', 'Historial'].entries()) {
      await ficha(page).getByRole('tab', { name: new RegExp(`^${nombre}`) }).click();
      expect(await alto()).toBe(inicial);
      await capturar(page, info, `ficha-curso-pestana-${indice + 2}`);
    }
    const cuerpo = ficha(page).locator('[data-cuerpo-dialogo]');
    expect(await cuerpo.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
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

test.describe('Publicación web del curso', () => {
  const PUBLICACION = `${LISTADO}/1/publicacion`;

  test('muestra la ficha guardada y el formulario se llena con los datos del curso', async ({ page }, info) => {
    await abrir(page, PUBLICACION);
    await expect(page.getByText('Vista previa en la web')).toBeVisible();
    await expect(page.getByText(/no coincide|Usar datos del curso/)).toHaveCount(0);
    await capturar(page, info, 'curso-publicacion');

    await page.getByRole('button', { name: 'Editar ficha' }).click();
    const formulario = page.getByRole('dialog', { name: 'Editar ficha pública' });
    // Los cuatro salen del curso, aunque la ficha guardada tuviera otros.
    await expect(formulario.getByLabel(/^Nombre/)).toHaveValue('Curso de prueba 1');
    await expect(formulario.getByLabel('Modalidad')).toHaveValue('presencial');
    await expect(formulario.getByLabel('Duración')).toHaveValue('180 horas');
    await expect(formulario.getByLabel('Horario')).toHaveValue('Lun 18:00–20:00');
    await expect(formulario.getByText('Se actualizaron: Modalidad, Duración, Horario.')).toBeVisible();
    // El resto conserva lo guardado en la ficha.
    await expect(formulario.getByRole('textbox', { name: /^Descripción/ })).toHaveValue('Descripción pública guardada en la ficha.');
    await expect(formulario.getByLabel('Certificación')).toHaveValue('Certificado físico');
    await capturar(page, info, 'curso-publicacion-formulario');
  });

  test('una ficha nueva copia la descripción del curso y deja vacío lo opcional', async ({ page }) => {
    await abrir(page, `${LISTADO}/2/publicacion`);
    await expect(page.getByText('Este curso todavía no tiene ficha pública')).toBeVisible();
    await page.getByRole('button', { name: 'Autorizar ficha' }).click();
    const formulario = page.getByRole('dialog', { name: 'Autorizar ficha pública' });
    await expect(formulario.getByRole('textbox', { name: /^Descripción/ })).toHaveValue('Descripción de prueba del curso.');
    for (const campo of ['Fecha de inicio', 'Certificación', 'Cómo inscribirse']) {
      await expect(formulario.getByLabel(campo)).toHaveValue('');
    }
    await expect(formulario.getByText(/Se actualizaron/)).toHaveCount(0);
  });

  test('una ficha vigente se ve «Visible en la web» y ofrece verla; no ofrece renovar', async ({ page }) => {
    await abrir(page, PUBLICACION);
    await expect(page.getByText('Visible en la web', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver en la web' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Renovar vigencia' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retirar' })).toBeVisible();
  });

  test('una ficha vencida lo dice y «Renovar vigencia» abre el formulario con 30 días desde hoy', async ({ page }) => {
    await abrir(page, `${LISTADO}/3/publicacion`);
    await expect(page.getByText('Publicación vencida')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver en la web' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Renovar vigencia' }).click();
    const formulario = page.getByRole('dialog', { name: 'Editar ficha pública' });
    await expect(formulario.getByLabel(/^Vigente desde/)).toHaveValue('2026-01-01');
    const hasta = await formulario.getByLabel(/^Vigente hasta/).inputValue();
    expect(hasta > '2026-12-01').toBe(true);
  });

  test('un borrador con fecha de inicio vencida la quita con un aviso y se guarda sin publicar ni confirmar', async ({ page }) => {
    await abrir(page, `${LISTADO}/4/publicacion`);
    await expect(page.getByText(/no se muestra/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Revisar y publicar' }).click();
    const formulario = page.getByRole('dialog', { name: 'Editar ficha pública' });
    await expect(formulario.getByText(/ya pasó y la web ya no la muestra/)).toBeVisible();
    await expect(formulario.getByLabel('Fecha de inicio')).toHaveValue('');
    // Sin confirmar, publicar se rechaza en el formulario…
    await formulario.getByRole('button', { name: 'Guardar y publicar' }).click();
    await expect(formulario.getByText('Confirma que el texto no incluye datos privados antes de publicar.')).toBeVisible();
    // …y el borrador no la exige.
    await limpiarPeticiones(page);
    await formulario.getByRole('button', { name: 'Guardar sin publicar' }).click();
    await expect(page.getByText('La ficha se guardó como borrador')).toBeVisible({ timeout: 45_000 });
    const envio = (await peticiones(page)).find((p) => p.metodo === 'PUT');
    expect(envio?.cuerpo).toMatchObject({ publicar: false });
  });

  test('con «preparar» y sin ficha, el formulario se abre solo', async ({ page }) => {
    await abrir(page, `${LISTADO}/2/publicacion?preparar=1`);
    await expect(page.getByRole('dialog', { name: 'Autorizar ficha pública' })).toBeVisible();
  });
});
