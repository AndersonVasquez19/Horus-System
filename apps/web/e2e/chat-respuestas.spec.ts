import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Presentación de cada tipo de respuesta del chat público. El servidor se simula en el navegador. */
const RESUMEN = 'Se centra en cómo las personas intercambian información.';
const FICHA = `Comunicación: ${RESUMEN} Modalidad: presencial. Duración: 2 semanas. Horario: 2:00 p. m. a 5:00 p. m.. Certificación: Certificado digital.`;
const LISTA = 'Cursos y capacitaciones vigentes: Matemática; Comunicación. Pregúntame por cualquiera para ver su modalidad o requisitos.';
const HORARIOS = [
  'Horarios actuales:',
  '«Matemática»: inicia el 5 de diciembre de 2026; el horario es sábados de 9 a 12.',
  '«Comunicación»: el horario es 2:00 p. m. a 5:00 p. m.; la fecha de inicio la confirma un asesor.',
].join('\n');
const PASOS = [
  'Para matricularte sigue estos pasos:',
  '1. Elige el curso vigente de tu interés en nuestra web.',
  '2. Envía tu comprobante (no compartas tus datos personales ni tu documento de identidad en este chat): nuestro personal registra tu matrícula.',
].join('\n');
const MOTIVO = 'Alternativa vigente disponible en Horus Group.';
const OTRA = 'Cursos y capacitaciones vigentes: Matemática. Además, hay novedades.';

const tarjeta = (id: number, titulo: string, descripcion: string, motivo?: string) => ({
  id: `cat_curso_publicacion_${id}`, tipo: 'curso', titulo, descripcion, url: '/educacion/cursos', imagen: null, accion: 'Ver información',
  ...(motivo ? { motivo } : {}),
});
const comparable = (titulo: string, duracion: string) =>
  `${titulo}: Resumen de ${titulo}. Modalidad: presencial. Duración: ${duracion}. Horario: 2:00 p. m. a 5:00 p. m.. Certificación: Certificado físico.`;

const TEMARIO = 'Lenguaje verbal y no verbal, escucha activa y exposición oral.';
const LARGA =
  'Se centra en cómo las personas intercambian información, significados y emociones mediante sistemas verbales y no verbales para construir relaciones y lograr objetivos comunes en distintos contextos personales, académicos y laborales.';
const PORTADA = 'https://api.prueba.test/storage/cursos/037d4074-1111-2222-3333-444455556666.jpg';

const RESPUESTAS: Record<string, { respuesta: string; tarjetas?: (Omit<ReturnType<typeof tarjeta>, 'imagen'> & { imagen: string | null })[] }> = {
  'ficha con temario': { respuesta: `${FICHA} Temario: ${TEMARIO}`, tarjetas: [tarjeta(3, 'Comunicación', RESUMEN)] },
  'con portada': { respuesta: FICHA, tarjetas: [{ ...tarjeta(3, 'Comunicación', RESUMEN), imagen: PORTADA }] },
  'descripción larga': { respuesta: 'No tengo ese curso.', tarjetas: [tarjeta(3, 'Comunicación', LARGA, MOTIVO)] },
  lista: { respuesta: LISTA },
  ficha: { respuesta: FICHA, tarjetas: [tarjeta(3, 'Comunicación', RESUMEN)] },
  'ficha sin tarjeta': { respuesta: FICHA },
  horarios: { respuesta: HORARIOS },
  pasos: { respuesta: PASOS },
  comparar: {
    respuesta: [comparable('Matemática', '8 semanas'), comparable('Comunicación', '2 semanas')].join('\n'),
    tarjetas: [tarjeta(1, 'Matemática', 'Resumen de Matemática.'), tarjeta(3, 'Comunicación', 'Resumen de Comunicación.')],
  },
  alternativas: {
    respuesta: 'Por ahora no tengo un curso o capacitación sobre ese tema.',
    tarjetas: [tarjeta(1, 'Matemática', 'Resumen de Matemática.', MOTIVO), tarjeta(3, 'Comunicación', RESUMEN, MOTIVO)],
  },
  otra: { respuesta: OTRA },
  comillas: { respuesta: '¿Te refieres a «Medios de pago» o a «Comunicación»?' },
};

const log = (page: Page) => page.locator('.hc-log');
const curso = (page: Page, titulo: string) => page.getByRole('region', { name: titulo, exact: true });

let enviados: string[] = [];

async function abrirChat(page: Page) {
  await expect(async () => {
    await page.getByRole('button', { name: 'Abrir chat con el asistente Horus' }).click({ timeout: 2000 });
    await expect(page.getByLabel('Escribe tu consulta')).toBeVisible({ timeout: 2000 });
  }).toPass();
}

async function preguntar(page: Page, texto: string) {
  await page.waitForTimeout(500); // el chat ignora dos envíos casi simultáneos
  await page.getByLabel('Escribe tu consulta').fill(texto);
  await page.getByRole('button', { name: 'Enviar consulta' }).click();
  await expect(page.getByRole('button', { name: 'Respuesta útil' }).last()).toBeVisible();
  await expect(page.locator('.hc-thinking')).toHaveCount(0);
}

/** Sin desborde horizontal ni faltas graves de accesibilidad en el panel. */
async function sinDesbordeNiFaltas(page: Page) {
  expect(await log(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const graves = (await new AxeBuilder({ page }).include('.hc-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
    .violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

const alto = (page: Page, titulo: string) => curso(page, titulo).evaluate((el) => Math.round(el.getBoundingClientRect().height));
const anchoPortada = (page: Page, titulo: string) =>
  curso(page, titulo).locator('.hc-card-cover').evaluate((el) => Math.round(el.getBoundingClientRect().width));

test.beforeEach(async ({ page }) => {
  enviados = [];
  await page.route(PORTADA, (ruta) => ruta.fulfill({ path: 'public/images/capacitaciones/convenios-institucionales.jpg' }));
  await page.route('**/api/chat', async (ruta) => {
    const { mensaje } = ruta.request().postDataJSON() as { mensaje: string };
    enviados.push(mensaje);
    // Como en producción, la respuesta registrada trae la referencia que permite votarla.
    await ruta.fulfill({ json: { respuesta_id: `1.${'a'.repeat(64)}`, ...(RESPUESTAS[mensaje] ?? { respuesta: 'Respuesta simulada.' }) } });
  });
  await page.goto('/');
  await abrirChat(page);
});

test('la lista de cursos se muestra en filas que se pueden tocar', async ({ page }) => {
  await preguntar(page, 'lista');
  const filas = page.getByRole('list', { name: 'Cursos vigentes' }).getByRole('button');
  await expect(filas).toHaveText(['Matemática', 'Comunicación']);
  await expect(log(page)).toContainText('Pregúntame por cualquiera para ver su modalidad o requisitos.');
  await expect(log(page)).not.toContainText('Matemática; Comunicación');
  expect((await filas.first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await sinDesbordeNiFaltas(page);

  await page.waitForTimeout(500);
  await filas.nth(1).click();
  await expect.poll(() => enviados.at(-1)).toBe('Dame detalles del curso Comunicación');
});

test('la ficha de un curso va dentro de su tarjeta, sin repetir el resumen', async ({ page }) => {
  await preguntar(page, 'ficha');
  const tarjetaCurso = curso(page, 'Comunicación');
  await expect(tarjetaCurso.locator('dt')).toHaveText(['Modalidad', 'Duración', 'Horario', 'Certificación']);
  await expect(tarjetaCurso.locator('dd')).toHaveText(['presencial', '2 semanas', '2:00 p. m. a 5:00 p. m.', 'Certificado digital']);
  await expect(log(page).getByText(RESUMEN)).toHaveCount(1);
  await expect(tarjetaCurso.getByRole('button', { name: 'Consultar aquí' })).toBeVisible();
  expect(await anchoPortada(page, 'Comunicación')).toBe(56);
  await sinDesbordeNiFaltas(page);

  await page.reload();
  await abrirChat(page);
  await expect(curso(page, 'Comunicación').locator('dt')).toHaveCount(4);
});

test('la ficha sin tarjeta muestra título, resumen y datos', async ({ page }) => {
  await preguntar(page, 'ficha sin tarjeta');
  await expect(log(page).getByRole('heading', { name: 'Comunicación' })).toBeVisible();
  await expect(log(page).locator('.hc-ficha dt')).toHaveCount(4);
  await expect(log(page)).not.toContainText('Comunicación: Se centra');
});

test('la ficha con temario, como llega en producción, también se ordena y lo muestra completo', async ({ page }) => {
  await preguntar(page, 'ficha con temario');
  const tarjetaCurso = curso(page, 'Comunicación');
  await expect(tarjetaCurso.locator('dt')).toHaveText(['Modalidad', 'Duración', 'Horario', 'Certificación']);
  await expect(tarjetaCurso.getByRole('heading', { name: 'Temario' })).toBeVisible();
  await expect(tarjetaCurso.locator('.hc-syllabus p')).toHaveText(TEMARIO);
  await expect(log(page).getByText(RESUMEN)).toHaveCount(1);
  await expect(log(page)).not.toContainText('Comunicación: Se centra');
  await sinDesbordeNiFaltas(page);
});

test('la miniatura muestra la portada completa, sin recortarla', async ({ page }) => {
  await preguntar(page, 'con portada');
  await expect(curso(page, 'Comunicación').getByRole('img', { name: 'Comunicación' })).toHaveCSS('object-fit', 'contain');
});

test('en las alternativas la descripción larga se ve entera', async ({ page }) => {
  await preguntar(page, 'descripción larga');
  const descripcion = curso(page, 'Comunicación').locator('p', { hasText: 'Se centra' });
  await expect(descripcion).toHaveText(LARGA);
  expect(await descripcion.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  // Más de tres líneas: el límite anterior la habría cortado.
  expect((await descripcion.boundingBox())?.height ?? 0).toBeGreaterThan(70);
});

test('los horarios se muestran con una fila por curso y conservan la introducción', async ({ page }) => {
  await preguntar(page, 'horarios');
  const filas = page.getByRole('list', { name: 'Horarios de los cursos' }).getByRole('listitem');
  await expect(filas).toHaveCount(2);
  await expect(filas.first()).toContainText('Matemática');
  await expect(filas.first().locator('dd')).toHaveText(['5 de diciembre de 2026', 'sábados de 9 a 12']);
  await expect(filas.nth(1)).toContainText('La fecha de inicio la confirma un asesor.');
  await expect(log(page)).toContainText('Horarios actuales:');
  await expect(log(page)).not.toContainText('el horario es');
  await sinDesbordeNiFaltas(page);
});

test('los pasos de matrícula van sin cajas y la advertencia de datos aparece como nota', async ({ page }) => {
  await preguntar(page, 'pasos');
  const pasos = log(page).locator('.hc-rich-item');
  await expect(pasos).toHaveCount(2);
  await expect(pasos.first()).toHaveCSS('border-top-width', '0px');
  await expect(pasos.nth(1)).toContainText('Envía tu comprobante: nuestro personal registra tu matrícula.');
  await expect(pasos.nth(1).locator('.hc-note')).toHaveText('No compartas tus datos personales ni tu documento de identidad en este chat.');
  await sinDesbordeNiFaltas(page);
});

test('en la comparación cada curso ocupa una tarjeta compacta', async ({ page }) => {
  await preguntar(page, 'comparar');
  for (const titulo of ['Matemática', 'Comunicación']) {
    expect(await anchoPortada(page, titulo)).toBe(56);
    expect(await alto(page, titulo)).toBeLessThanOrEqual(230);
    await expect(curso(page, titulo).getByRole('button', { name: 'Consultar aquí' })).toBeVisible();
    // «Ver información» cabe en una sola línea.
    const texto = curso(page, titulo).getByRole('link').locator('span');
    expect(await texto.evaluate((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().height)).toBeLessThan(24);
  }
  await sinDesbordeNiFaltas(page);
});

test('las alternativas se anuncian una sola vez y van en tarjetas compactas', async ({ page }) => {
  await preguntar(page, 'alternativas');
  await expect(log(page).getByText('Otras opciones vigentes')).toHaveCount(1);
  await expect(log(page)).not.toContainText(MOTIVO);
  await expect(log(page)).not.toContainText('Otra opción:');
  await expect(curso(page, 'Matemática')).toContainText('Resumen de Matemática.');
  expect(await anchoPortada(page, 'Matemática')).toBe(56);
  await sinDesbordeNiFaltas(page);
});

test('un texto con otro formato se muestra tal como llegó', async ({ page }) => {
  await preguntar(page, 'otra');
  await expect(log(page).getByText(OTRA)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Cursos vigentes' })).toHaveCount(0);
});

test('a 320 px ninguna presentación desborda', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const caso of ['lista', 'ficha', 'horarios', 'pasos', 'comparar', 'alternativas']) {
    await preguntar(page, caso);
    expect(await log(page).evaluate((el) => el.scrollWidth - el.clientWidth), caso).toBeLessThanOrEqual(0);
  }
});

test('las respuestas no muestran las comillas «» y el curso sigue en negrita', async ({ page }) => {
  await preguntar(page, 'comillas');
  const respuesta = page.locator('.hc-message').last();
  await expect(respuesta).toContainText('¿Te refieres a Medios de pago o a Comunicación?');
  await expect(respuesta).not.toContainText('«');
  await expect(respuesta.locator('.hc-badge-course')).toHaveText(['Medios de pago', 'Comunicación']);
});
