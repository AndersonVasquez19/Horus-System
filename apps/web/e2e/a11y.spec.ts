import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { abrir, pulsarBotonDeMenu } from './ayudas';

/**
 * Accesibilidad automática con axe (WCAG 2.0/2.1 A y AA). Axe detecta una parte de los problemas (contraste, nombres
 * accesibles, roles ARIA, etiquetas); no sustituye a una revisión manual con lector de pantalla.
 * Se exigen cero violaciones graves (`serious` o `critical`).
 */
async function violacionesGraves(page: Page) {
  const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return resultado.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} ⟶ ${n.html.replace(/\s+/g, ' ').slice(0, 220)}`).join(' | ')}`);
}

test.describe('Páginas del panel', () => {
  const rutas: [string, string][] = [
    ['Tablero', '/admin/academico'],
    ['Estudiantes', '/admin/academico/estudiantes'],
    ['Estudiante (ficha)', '/admin/academico/estudiantes?ver=1'],
    ['Cursos', '/admin/academico/cursos'],
    ['Curso (ficha)', '/admin/academico/cursos?ver=1'],
    ['Curso (publicación web)', '/admin/academico/cursos/1/publicacion'],
    ['Curso sin ficha pública', '/admin/academico/cursos/2/publicacion'],
    ['Matrícula (ficha con pagos)', '/admin/academico/matriculas/1'],
    ['Certificados', '/admin/academico/certificados'],
    ['Convocatorias', '/admin/academico/convocatorias'],
    ['Convocatoria (ficha)', '/admin/academico/convocatorias/11111111-1111-4111-8111-111111111111'],
    ['Notificaciones', '/admin/academico/notificaciones'],
    ['Reportes (matrículas)', '/admin/academico/reportes'],
    ['Reportes (cobranza, con gráfico)', '/admin/academico/reportes?tipo=cobranza'],
    ['Reportes (certificados, tabular)', '/admin/academico/reportes?tipo=certificados'],
    ['Asistente virtual', '/admin/academico/asistente'],
    ['Asistente (conversaciones)', '/admin/academico/asistente?vista=conversaciones'],
    ['Asistente (probador)', '/admin/academico/asistente?vista=probar'],
    ['Buscar (resultados)', '/admin/academico/buscar?q=Ana'],
    ['Usuarios', '/admin/academico/usuarios'],
    ['Usuarios (dados de baja)', '/admin/academico/usuarios?eliminados=1'],
    ['Roles y permisos', '/admin/academico/roles'],
    ['Historial de actividad', '/admin/academico/auditoria'],
    ['Aprobaciones', '/admin/academico/aprobaciones'],
    ['Libro de reclamaciones', '/admin/academico/reclamaciones'],
    ['Mensajes de contacto', '/admin/academico/reclamaciones?vista=mensajes'],
    ['Expediente de reclamación', '/admin/academico/reclamaciones/00000000-0000-4000-8000-000000000001'],
    ['Hoja de reclamación', '/admin/academico/reclamaciones/00000000-0000-4000-8000-000000000001/hoja'],
    ['Mi perfil', '/admin/academico/perfil'],
    ['Exportar datos', '/admin/academico/respaldo'],
  ];
  for (const [nombre, ruta] of rutas) {
    test(`${nombre}: sin violaciones graves`, async ({ page }) => {
      await abrir(page, ruta);
      expect(await violacionesGraves(page)).toEqual([]);
    });
  }

  test('Matrículas con el menú ⋯ abierto: sin violaciones graves', async ({ page }) => {
    await abrir(page, '/admin/academico/matriculas');
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para matrícula #1' }));
    await expect(page.getByRole('menu')).toBeVisible();
    expect(await violacionesGraves(page)).toEqual([]);
  });

  test('Estudiantes con el menú ⋯ abierto: sin violaciones graves', async ({ page }) => {
    await abrir(page, '/admin/academico/estudiantes');
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para estudiante 70000001' }));
    await expect(page.getByRole('menu')).toBeVisible();
    expect(await violacionesGraves(page)).toEqual([]);
  });

  test('Certificados con el menú ⋯ abierto: sin violaciones graves', async ({ page }) => {
    await abrir(page, '/admin/academico/certificados');
    await pulsarBotonDeMenu(page.getByRole('button', { name: 'Más acciones para certificado HORUS-2026-0001' }));
    await expect(page.getByRole('menu')).toBeVisible();
    expect(await violacionesGraves(page)).toEqual([]);
  });

  test('Panel «Registrar estudiante» abierto: sin violaciones graves', async ({ page }) => {
    await abrir(page, '/admin/academico/estudiantes');
    await page.getByRole('button', { name: 'Nuevo estudiante' }).click();
    await expect(page.getByRole('dialog', { name: 'Registrar estudiante' })).toBeVisible();
    expect(await violacionesGraves(page)).toEqual([]);
  });
});

test.describe('Páginas públicas del panel', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const rutasAcceso: [string, string, string][] = [
    ['Inicio de sesión', '/login', 'Inicia sesión'],
    ['Registro', '/registro', 'Crea tu cuenta'],
    ['Recuperar contraseña', '/recuperar-contrasena', 'Restablece tu contraseña'],
    ['Restablecer contraseña', '/restablecer-contrasena', 'Crea tu contraseña nueva'],
  ];

  for (const [nombre, ruta, titulo] of rutasAcceso) {
    test(`${nombre}: sin violaciones graves`, async ({ page }) => {
      await page.goto(ruta);
      await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
      expect(await violacionesGraves(page)).toEqual([]);
    });
  }
});
