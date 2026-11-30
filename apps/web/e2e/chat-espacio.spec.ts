import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { esMovil } from './ayudas';

/** Espacio, jerarquía y legibilidad del chat público. El servidor se simula en el navegador. */
const REFERENCIA = `1.${'a'.repeat(64)}`;
const TARJETA = {
  id: 'cat_curso_publicacion_1', tipo: 'curso', titulo: 'Matemática', descripcion: 'Resumen de Matemática.',
  url: '/educacion/cursos', imagen: null, accion: 'Ver información', motivo: 'Coincide con lo que buscas.',
};
const FICHA = 'Matemática: Resumen de Matemática. Modalidad: virtual. Duración: 8 semanas. Certificación: Certificado físico. Temario: Fracciones.';
const RESPUESTAS: Record<string, Record<string, unknown>> = {
  uno: { respuesta: 'Primera respuesta.', sugerencias: ['schedule', 'modality', 'enrollment', 'compare'], respuesta_id: REFERENCIA },
  dos: { respuesta: 'Segunda respuesta.', sugerencias: ['details'], respuesta_id: REFERENCIA },
  'sin referencia': { respuesta: 'Respuesta que no se pudo registrar.' },
  todo: {
    respuesta: FICHA, tarjetas: [TARJETA], enlaces: ['/educacion/cursos'], sugerencias: ['enrollment', 'compare'], respuesta_id: REFERENCIA,
  },
  whatsapp: {
    respuesta: 'Para matricularte sigue estos pasos:\n1. Elige el curso.\n2. Escríbenos al +51 972 021 374.', respuesta_id: REFERENCIA,
  },
};

const panel = (page: Page) => page.locator('.hc-dialog');
const log = (page: Page) => page.locator('.hc-log');
const sugeridos = (page: Page) => page.getByRole('group', { name: 'Consultas rápidas sugeridas' });
const utiles = (page: Page) => page.getByRole('button', { name: 'Respuesta útil' });
const copiar = (page: Page) => page.getByRole('button', { name: 'Copiar respuesta' });
const alto = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().height);

async function preguntar(page: Page, texto: string, esperado: string) {
  await page.waitForTimeout(500); // el chat ignora dos envíos casi simultáneos
  await page.getByLabel('Escribe tu consulta').fill(texto);
  await page.getByRole('button', { name: 'Enviar consulta' }).click();
  await expect(log(page).getByText(esperado).first()).toBeVisible();
  await expect(page.locator('.hc-thinking')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/chat/voto', (ruta) => ruta.fulfill({ json: { ok: true } }));
  await page.route('**/api/chat/orientador', (ruta) =>
    ruta.fulfill({ json: { cursos: ['Álgebra', 'Biología', 'Cálculo', 'Dibujo'].map((titulo) => ({ titulo, modalidad: 'virtual' })) } }),
  );
  await page.route('**/api/chat', async (ruta) => {
    const { mensaje } = ruta.request().postDataJSON() as { mensaje: string };
    if (mensaje === 'falla') return ruta.fulfill({ status: 503, json: {} });
    return ruta.fulfill({ json: RESPUESTAS[mensaje] ?? { respuesta: 'Respuesta simulada.', respuesta_id: REFERENCIA } });
  });
  await page.goto('/');
  await expect(async () => {
    await page.getByRole('button', { name: 'Abrir chat con el asistente Horus' }).click({ timeout: 2000 });
    await expect(page.getByLabel('Escribe tu consulta')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.waitForTimeout(400);
});

test('la cabecera ocupa una fila y la franja fija ya no existe', async ({ page }) => {
  await preguntar(page, 'uno', 'Primera respuesta.');
  expect(await alto(page, '.hc-header')).toBeLessThanOrEqual(66);
  await expect(page.getByText('Información del catálogo')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Asistente Horus' })).toBeVisible();
});

test('sin conexión aparece un aviso y desaparece al volver', async ({ page, context }) => {
  const aviso = panel(page).getByText('Sin conexión a internet');
  await expect(aviso).toHaveCount(0);
  await context.setOffline(true);
  await expect(aviso).toBeVisible();
  await context.setOffline(false);
  await expect(aviso).toHaveCount(0);
});

test('el campo es compacto y conserva su nombre, la ayuda y el aviso de datos personales', async ({ page }) => {
  // El aviso sobre IA y datos personales ocupa dos líneas en el teléfono.
  expect(await alto(page, '.hc-compose')).toBeLessThanOrEqual(124);
  await expect(panel(page).getByText('No compartas datos personales en el chat.')).toBeVisible();
  const campo = page.getByRole('textbox', { name: 'Escribe tu consulta' });
  await expect(campo).toHaveAttribute('placeholder', 'Escribe tu consulta…');
  await expect(campo).toHaveAccessibleDescription(/Enter para enviar/);
});

test('en un teléfono la conversación ocupa al menos el 72 % del alto', async ({ page }, info) => {
  test.skip(!esMovil(info), 'La meta se mide a 360×740.');
  await preguntar(page, 'uno', 'Primera respuesta.');
  expect((await alto(page, '.hc-log')) / 740).toBeGreaterThanOrEqual(0.72);
});

test('las sugerencias son hasta tres y solo las de la última respuesta', async ({ page }) => {
  await preguntar(page, 'uno', 'Primera respuesta.');
  await expect(sugeridos(page).getByRole('button')).toHaveText(['Ver horario', 'Ver modalidad', 'Cómo matricularme']);
  await preguntar(page, 'dos', 'Segunda respuesta.');
  await expect(sugeridos(page)).toHaveCount(1);
  await expect(sugeridos(page).getByRole('button')).toHaveText(['Más detalles']);
});

test('el menú de orientación conserva todas sus opciones: son la respuesta', async ({ page }) => {
  await page.getByRole('button', { name: 'Ayúdame a elegir un curso' }).click();
  await expect(sugeridos(page).getByRole('button')).toHaveCount(6);
  await expect(copiar(page)).toHaveCount(0);
  await expect(utiles(page)).toHaveCount(0);
});

test('copiar y votar solo aparecen en respuestas del servidor que se pueden votar', async ({ page }) => {
  await preguntar(page, 'sin referencia', 'Respuesta que no se pudo registrar.');
  await expect(copiar(page)).toHaveCount(0);
  await preguntar(page, 'falla', 'El asistente no está disponible');
  await expect(utiles(page)).toHaveCount(0);

  await preguntar(page, 'dos', 'Segunda respuesta.');
  await expect(copiar(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Necesito más ayuda' }).click();
  await expect(log(page)).toContainText('Gracias por avisarme.');
  // El mensaje de ayuda lo escribe el propio chat: no se vota, así que no genera otra ayuda.
  await expect(utiles(page)).toHaveCount(1);
  await expect(copiar(page)).toHaveCount(1);
});

test('todos los botones y enlaces del chat miden al menos 44 px de alto', async ({ page }) => {
  const pequenos = () =>
    panel(page).evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('button, a[href]')]
        .filter((n) => n.offsetParent !== null && n.getBoundingClientRect().height < 43.5)
        .map((n) => `${n.getAttribute('aria-label') ?? n.textContent?.trim()} (${Math.round(n.getBoundingClientRect().height)})`),
    );
  expect(await pequenos()).toEqual([]);
  await preguntar(page, 'todo', 'Resumen de Matemática.');
  await page.getByRole('button', { name: 'Consultar aquí' }).click();
  await expect(page.locator('.hc-focus-bar')).toBeVisible();
  await preguntar(page, 'todo', 'Resumen de Matemática.');
  await preguntar(page, 'whatsapp', 'Para matricularte sigue estos pasos:');
  expect(await pequenos()).toEqual([]);
});

test('el texto usa cuatro tamaños: 12, 14, 16 y 18 px', async ({ page }) => {
  const otros = () =>
    panel(page).evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('*')]
        .filter((n) => n.offsetParent !== null && !n.closest('.sr-only'))
        .filter((n) => [...n.childNodes].some((h) => h.nodeType === 3 && (h.textContent ?? '').trim() !== '') || n.tagName === 'TEXTAREA')
        .filter((n) => !['12px', '14px', '16px', '18px'].includes(getComputedStyle(n).fontSize))
        .map((n) => `${n.className || n.tagName}: ${getComputedStyle(n).fontSize}`),
    );
  expect(await otros()).toEqual([]);
  await preguntar(page, 'todo', 'Resumen de Matemática.');
  expect(await otros()).toEqual([]);
  await preguntar(page, 'whatsapp', 'Para matricularte sigue estos pasos:');
  await page.getByRole('button', { name: 'Consultar aquí' }).click();
  expect(await otros()).toEqual([]);
});

test('el texto de ejemplo y el borde del campo tienen contraste suficiente', async ({ page }) => {
  const contraste = await page.evaluate(() => {
    const campo = document.querySelector('#mensaje-chat') as HTMLTextAreaElement;
    const caja = campo.closest('form') as HTMLElement;
    const zona = caja.closest('.hc-compose') as HTMLElement;
    const luz = (color: string) => {
      const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => Number(v) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const razon = (a: string, b: string) => {
      const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    };
    // El borde se mide sin foco.
    campo.blur();
    return {
      ejemplo: razon(getComputedStyle(campo, '::placeholder').color, getComputedStyle(caja).backgroundColor),
      borde: razon(getComputedStyle(caja).borderTopColor, getComputedStyle(zona).backgroundColor),
    };
  });
  expect(contraste.ejemplo).toBeGreaterThanOrEqual(4.5);
  expect(contraste.borde).toBeGreaterThanOrEqual(3);
});

test('el escudo del aviso queda junto a la primera palabra, en una o dos líneas', async ({ page }, info) => {
  const separacion = () =>
    page.locator('.hc-privacy-hint').evaluate((el) => {
      const escudo = (el.querySelector('svg') as SVGElement).getBoundingClientRect();
      const recorrido = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let texto = recorrido.nextNode();
      while (texto && (texto.textContent ?? '').trim() === '') texto = recorrido.nextNode();
      const rango = document.createRange();
      rango.setStart(texto as Node, 0);
      rango.setEnd(texto as Node, 1);
      const letra = rango.getBoundingClientRect();
      return {
        hueco: Math.round(letra.left - escudo.right),
        misma: Math.abs((escudo.top + escudo.bottom) / 2 - (letra.top + letra.bottom) / 2) <= 5,
      };
    });
  for (const ancho of esMovil(info) ? [360, 320] : [1280]) {
    await page.setViewportSize({ width: ancho, height: 740 });
    const medida = await separacion();
    expect(medida.hueco, `ancho ${ancho}`).toBeGreaterThanOrEqual(2);
    expect(medida.hueco, `ancho ${ancho}`).toBeLessThanOrEqual(9);
    expect(medida.misma, `ancho ${ancho}`).toBe(true);
  }
});

test('al escribir, el campo muestra un solo borde de foco', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Escribe tu consulta' });
  const caja = page.locator('.hc-compose form');
  const medidas = () => caja.evaluate((el) => [el.getBoundingClientRect().height, el.querySelector('textarea')?.getBoundingClientRect().width]);
  await campo.evaluate((el: HTMLTextAreaElement) => el.blur());
  const sinFoco = await medidas();
  await campo.click();
  await campo.pressSequentially('Qué');
  // El área de texto no dibuja el suyo y la caja usa un solo trazo: su borde, sin contorno ni sombra encima.
  await expect(campo).toHaveCSS('outline-style', 'none');
  await expect(caja).toHaveCSS('border-top-color', 'rgb(29, 78, 216)');
  await expect(caja).toHaveCSS('border-top-width', '2px');
  await expect(caja).toHaveCSS('outline-style', 'none');
  await expect(caja).toHaveCSS('box-shadow', 'none');
  // Enfocar no desplaza ni cambia el tamaño del campo.
  expect(await medidas()).toEqual(sinFoco);
});

test('el campo no muestra barra de desplazamiento y una línea cabe entera', async ({ page }) => {
  const campo = page.getByRole('textbox', { name: 'Escribe tu consulta' });
  // La barra global del sitio (ámbar) no debe aparecer dentro del campo.
  await expect(campo).toHaveCSS('scrollbar-width', 'none');
  const sobra = await campo.evaluate((el) => {
    const s = getComputedStyle(el);
    return parseFloat(s.lineHeight) + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) - parseFloat(s.minHeight);
  });
  expect(sobra).toBeLessThanOrEqual(0);
  // Un texto de varias líneas se sigue pudiendo recorrer.
  await campo.fill(Array.from({ length: 8 }, (_, i) => `línea ${i + 1}`).join('\n'));
  expect(await campo.evaluate((el) => getComputedStyle(el).overflowY)).not.toBe('hidden');
});

test('a 320 px no hay desborde ni faltas graves de accesibilidad', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await preguntar(page, 'todo', 'Resumen de Matemática.');
  await preguntar(page, 'whatsapp', 'Para matricularte sigue estos pasos:');
  for (const selector of ['.hc-log', '.hc-dialog']) {
    expect(await page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth), selector).toBeLessThanOrEqual(0);
  }
  const graves = (await new AxeBuilder({ page }).include('.hc-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
    .violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
