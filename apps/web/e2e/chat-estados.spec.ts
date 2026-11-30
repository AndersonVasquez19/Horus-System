import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { esMovil } from './ayudas';

/** Estados, avisos y confianza del chat público. El servidor se simula en el navegador. */
const REFERENCIA = `1.${'a'.repeat(64)}`;
const CONTINGENCIA =
  'Ahora mismo no puedo responder esa consulta. Puedo ayudarte con cursos, capacitaciones y atención al cliente. Escríbenos al +51 972 021 374 y un asesor te atenderá.';
const TARJETA = {
  id: 'cat_curso_publicacion_1', tipo: 'curso', titulo: 'Matemática', descripcion: 'Resumen de Matemática.',
  url: '/educacion/cursos', imagen: null, accion: 'Ver información',
};
const LISTA = 'Cursos y capacitaciones vigentes: Matemática; Comunicación. Pregúntame por cualquiera para ver su modalidad o requisitos.';
const PREGUNTA_CURSOS = '¿Qué cursos ofrecen?';

let enviados: { mensaje: string; session_id: string }[] = [];

const log = (page: Page) => page.locator('.hc-log');
const panel = (page: Page) => page.locator('#horus-chat-panel');
const campo = (page: Page) => page.getByRole('textbox', { name: 'Escribe tu consulta' });
const avisos = (page: Page) => page.locator('.hc-notice');
const barra = (page: Page) => page.locator('.hc-focus-bar');

async function abrirChat(page: Page) {
  await expect(async () => {
    await page.getByRole('button', { name: 'Abrir chat con el asistente Horus' }).click({ timeout: 2000 });
    await expect(campo(page)).toBeVisible({ timeout: 2000 });
  }).toPass();
}

async function enviar(page: Page, texto: string) {
  await page.waitForTimeout(500); // el chat ignora dos envíos casi simultáneos
  await campo(page).fill(texto);
  await page.getByRole('button', { name: 'Enviar consulta' }).click();
}

async function preguntar(page: Page, texto: string, esperado: string) {
  await enviar(page, texto);
  await expect(log(page).getByText(esperado).first()).toBeVisible();
  await expect(page.locator('.hc-thinking')).toHaveCount(0);
}

async function sinFaltasGraves(page: Page) {
  const graves = (await new AxeBuilder({ page }).include('.hc-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
    .violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  enviados = [];
  // Anota cómo se pide cada desplazamiento (suave o directo).
  await page.addInitScript(() => {
    const original = Element.prototype.scrollIntoView;
    const pedidos: string[] = [];
    (window as unknown as { desplazamientos: string[] }).desplazamientos = pedidos;
    Element.prototype.scrollIntoView = function (opciones?: boolean | ScrollIntoViewOptions) {
      pedidos.push(typeof opciones === 'object' ? (opciones.behavior ?? 'auto') : 'auto');
      original.call(this, opciones);
    };
  });
  await page.route('**/api/chat/orientador', (ruta) => ruta.fulfill({ json: { cursos: [] } }));
  await page.route('**/api/chat', async (ruta) => {
    const cuerpo = ruta.request().postDataJSON() as { mensaje: string; session_id: string };
    enviados.push(cuerpo);
    const { mensaje } = cuerpo;
    if (mensaje === 'limite') return ruta.fulfill({ status: 429, headers: { 'Retry-After': '3' }, json: {} });
    if (mensaje === 'falla') return ruta.fulfill({ status: 503, json: {} });
    if (mensaje === 'contingencia') return ruta.fulfill({ json: { respuesta: CONTINGENCIA, fuente: 'respaldo', respuesta_id: REFERENCIA } });
    if (mensaje === 'lenta') await new Promise((listo) => setTimeout(listo, 6000));
    if (mensaje === PREGUNTA_CURSOS) return ruta.fulfill({ json: { respuesta: LISTA, fuente: 'advisor', respuesta_id: REFERENCIA } });
    if (mensaje === 'tarjeta') {
      return ruta.fulfill({ json: { respuesta: 'Esta es la opción.', fuente: 'advisor', tarjetas: [TARJETA], respuesta_id: REFERENCIA } });
    }
    if (mensaje === 'larga') {
      return ruta.fulfill({ json: { respuesta: Array.from({ length: 30 }, (_, i) => `${i + 1}. Paso de ejemplo.`).join('\n'), fuente: 'advisor' } });
    }
    return ruta.fulfill({ json: { respuesta: `Recibido: ${mensaje}.`, fuente: 'advisor', respuesta_id: REFERENCIA } });
  });
  await page.goto('/');
  await abrirChat(page);
  await page.waitForTimeout(400);
});

test('una respuesta de contingencia se distingue de una normal, también al recargar', async ({ page }) => {
  await preguntar(page, 'hola', 'Recibido: hola.');
  await expect(avisos(page)).toHaveCount(0);

  await preguntar(page, 'contingencia', 'Ahora mismo no puedo responder');
  await expect(avisos(page)).toHaveCount(1);
  await expect(avisos(page)).toContainText('Aviso');
  await expect(avisos(page)).toContainText('Ahora mismo no puedo responder');
  await sinFaltasGraves(page);

  await page.reload();
  await abrirChat(page);
  await expect(avisos(page)).toHaveCount(1);
});

test('un fallo del servidor se muestra como aviso con reintento y WhatsApp', async ({ page }) => {
  await preguntar(page, 'falla', 'El asistente no está disponible');
  await expect(avisos(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Contactar por WhatsApp' })).toBeVisible();
});

test('con demasiadas consultas dice cuánto esperar y habilita el reintento al terminar', async ({ page }) => {
  await preguntar(page, 'limite', 'Estás enviando consultas muy seguido');
  await expect(avisos(page)).toHaveCount(1);
  const reintento = avisos(page).locator('..').getByRole('button', { name: /^Reintentar/ });
  await expect(reintento).toBeDisabled();
  await expect(reintento).toHaveText(/Reintentar en [1-3] s/);
  await expect(reintento).toBeEnabled({ timeout: 6000 });
  await expect(reintento).toHaveText('Reintentar');

  await reintento.click();
  await expect.poll(() => enviados.filter((e) => e.mensaje === 'limite').length).toBe(2);
});

test('si la respuesta tarda, la espera lo dice', async ({ page }) => {
  await enviar(page, 'lenta');
  const espera = page.locator('.hc-thinking');
  await expect(espera).toHaveText('Buscando…');
  await expect(espera).toHaveText('Sigo buscando…', { timeout: 5500 });
  await expect(log(page).getByText('Recibido: lenta.')).toBeVisible();
});

test('la bienvenida dice en qué puede ayudar', async ({ page }) => {
  await expect(log(page)).toContainText('Puedo ayudarte con cursos, horarios, matrícula, asesoramiento, convenios y contacto.');
});

test('desde una página de curso y desde una tarjeta aparece el mismo mensaje claro', async ({ page }) => {
  // Las comillas «» no se muestran (30/11/2026): el título va en negrita.
  const mensaje = (titulo: string) => `Consultas sobre el curso ${titulo}. ¿Qué quieres saber?`;
  const opciones = ['Horario y fecha de inicio', 'Modalidad del curso', 'Más detalles del curso', 'Cómo matricularme'];
  const grupo = page.getByRole('group', { name: 'Consultas rápidas sugeridas' });

  await page.evaluate(() => window.dispatchEvent(new CustomEvent('horus-consultar-curso', { detail: { titulo: 'Comunicación' } })));
  await expect(log(page)).toContainText(mensaje('Comunicación'));
  await expect(log(page).getByText('¡Hola!', { exact: false })).toHaveCount(1); // solo la bienvenida
  await expect(grupo.getByRole('button')).toHaveText(opciones);

  await preguntar(page, 'tarjeta', 'Esta es la opción.');
  await page.getByRole('button', { name: 'Consultar aquí' }).click();
  await expect(log(page)).toContainText(mensaje('Matemática'));
  await expect(grupo.getByRole('button')).toHaveText(opciones);
});

test('«Ver todos» quita el curso, pide la lista en una conversación nueva del servidor y la muestra', async ({ page }) => {
  await preguntar(page, 'tarjeta', 'Esta es la opción.');
  await page.getByRole('button', { name: 'Consultar aquí' }).click();
  await expect(barra(page)).toBeVisible();

  await page.waitForTimeout(500);
  await barra(page).getByRole('button', { name: /^Ver todos/ }).click();
  await expect(barra(page)).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Cursos vigentes' }).getByRole('button')).toHaveText(['Matemática', 'Comunicación']);
  expect(enviados.at(-1)?.mensaje).toBe(PREGUNTA_CURSOS);
  expect(enviados.at(-1)?.session_id).not.toBe(enviados[0].session_id);
});

test('el chat avisa de que usa inteligencia artificial y puede equivocarse, sin nombrar al proveedor', async ({ page }) => {
  await expect(page.locator('.hc-header')).toContainText('Respuestas automáticas');
  await expect(page.locator('.hc-compose')).toContainText('Horus usa inteligencia artificial y puede cometer errores.');
  await expect(page.locator('.hc-compose')).not.toContainText('Google');
  await expect(page.locator('.hc-compose')).toContainText('No compartas datos personales en el chat.');
});

test('reiniciar se puede deshacer y recupera la misma conversación', async ({ page }) => {
  const deshacer = page.getByRole('button', { name: 'Deshacer' });
  await preguntar(page, 'primera', 'Recibido: primera.');
  await page.getByRole('button', { name: 'Reiniciar conversación' }).click();
  await expect(log(page)).not.toContainText('Recibido: primera.');
  await expect(log(page)).toContainText('Conversación reiniciada.');
  await sinFaltasGraves(page);

  await deshacer.click();
  await expect(log(page)).toContainText('Recibido: primera.');
  await expect(deshacer).toHaveCount(0);
  await preguntar(page, 'segunda', 'Recibido: segunda.');
  expect(enviados.at(-1)?.session_id).toBe(enviados[0].session_id);

  // Con un mensaje nuevo ya no se puede recuperar lo anterior.
  await page.getByRole('button', { name: 'Reiniciar conversación' }).click();
  await expect(deshacer).toBeVisible();
  await preguntar(page, 'tercera', 'Recibido: tercera.');
  await expect(deshacer).toHaveCount(0);
  expect(enviados.at(-1)?.session_id).not.toBe(enviados[0].session_id);
});

test('el panel solo es modal, y bloquea la página, cuando la cubre en el teléfono', async ({ page }, info) => {
  const bloqueo = () => page.evaluate(() => document.body.style.overflow);
  const cerrar = async () => {
    await page.getByRole('button', { name: 'Cerrar chat' }).click();
    await expect(panel(page)).toHaveCount(0);
  };
  // El valor de la página con el chat cerrado (otros componentes pueden haber puesto el suyo) debe recuperarse tal cual.
  await cerrar();
  const original = await bloqueo();
  expect(original).not.toBe('hidden');
  await abrirChat(page);
  if (esMovil(info)) {
    await expect(panel(page)).toHaveAttribute('aria-modal', 'true');
    expect(await bloqueo()).toBe('hidden');
    await cerrar();
    expect(await bloqueo()).toBe(original);
  } else {
    await expect(panel(page)).toHaveAttribute('aria-modal', 'false');
    expect(await bloqueo()).toBe(original);
    // Sin ser modal, el teclado puede salir del panel.
    await panel(page).evaluate((el: HTMLElement) => el.focus());
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.getElementById('horus-chat-panel')?.contains(document.activeElement))).toBe(false);
  }
});

for (const preferencia of ['reduce', 'no-preference'] as const) {
  test(`el desplazamiento respeta la preferencia de movimiento (${preferencia})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: preferencia });
    await page.evaluate(() => ((window as unknown as { desplazamientos: string[] }).desplazamientos.length = 0));
    await preguntar(page, 'hola', 'Recibido: hola.');
    await page.waitForTimeout(300);
    const pedidos = await page.evaluate(() => (window as unknown as { desplazamientos: string[] }).desplazamientos);
    expect(pedidos.length).toBeGreaterThan(0);
    expect([...new Set(pedidos)]).toEqual([preferencia === 'reduce' ? 'auto' : 'smooth']);
  });
}

test('al subir en una conversación larga aparece «Ir a lo último»', async ({ page }) => {
  const irAlFinal = page.getByRole('button', { name: 'Ir a lo último' });
  await expect(irAlFinal).toHaveCount(0);
  await preguntar(page, 'larga', 'Paso de ejemplo.');
  await page.waitForTimeout(800);
  await log(page).evaluate((el) => (el.scrollTop = 0));
  await expect(irAlFinal).toBeVisible();
  expect((await irAlFinal.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5);

  await irAlFinal.click();
  await expect(irAlFinal).toHaveCount(0);
  await expect.poll(() => log(page).evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(8);
});
