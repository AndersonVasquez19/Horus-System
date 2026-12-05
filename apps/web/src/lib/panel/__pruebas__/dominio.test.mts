import { describe, expect, it } from 'vitest';
import { estado, opcionesEstado } from '../estados';
import { aCentimos, deCentimos, esPositivo, plural } from '../formato';
import { conConsulta, rutas } from '../rutas';
import { requiereCaptura } from '../reglas';

describe('estados', () => {
  it('devuelve etiqueta y tono de un estado conocido', () => {
    expect(estado('cobro', 'pagada')).toEqual({ texto: 'Pagado', tono: 'exito' });
    expect(estado('matricula', 'pagada')).toEqual({ texto: 'Pagada', tono: 'exito' });
    expect(estado('convocatoria', 'en_curso').tono).toBe('progreso');
  });

  it('muestra un valor desconocido tal cual y en tono neutro, y un vacío como guion', () => {
    expect(estado('reclamacion', 'otro')).toEqual({ texto: 'otro', tono: 'neutro' });
    expect(estado('reclamacion', null)).toEqual({ texto: '—', tono: 'neutro' });
  });

  it('arma las opciones de filtro, con exclusiones', () => {
    expect(opcionesEstado('cobro', ['sin_obligacion'])).toEqual({
      pendiente: 'Pendiente',
      parcial: 'Parcial',
      pagada: 'Pagado',
      anulada: 'Cobro anulado',
    });
  });
});

describe('rutas', () => {
  it('omite los parámetros vacíos o falsos', () => {
    expect(conConsulta('/x', { a: 1, b: '', c: null, d: false, e: true })).toBe('/x?a=1&e=1');
  });

  it('construye rutas de sección, detalle y ficha', () => {
    expect(rutas.inicio).toBe('/admin/academico');
    expect(rutas.matriculas.detalle(7)).toBe('/admin/academico/matriculas/7');
    expect(rutas.matriculas.editar(7)).toBe('/admin/academico/matriculas/7?editar=1');
    expect(rutas.matriculas.nueva({ curso_id: 3 })).toBe('/admin/academico/matriculas/nueva?curso_id=3');
    expect(rutas.cursos.publicacion(5, { preparar: true })).toBe('/admin/academico/cursos/5/publicacion?preparar=1');
    expect(rutas.estudiantes.ficha(9, 'busqueda=ana&ver=2')).toBe('/admin/academico/estudiantes?busqueda=ana&ver=9');
    expect(rutas.buscar()).toBe('/admin/academico/buscar');
  });
});

describe('formato de dinero y plurales', () => {
  it('convierte importes a céntimos sin coma flotante', () => {
    expect(aCentimos('250')).toBe(25000);
    expect(aCentimos('0.1')).toBe(10);
    expect(aCentimos('12,05')).toBe(1205);
    expect(aCentimos(19.99)).toBe(1999);
    expect(aCentimos('1.234')).toBeNaN();
    expect(aCentimos('abc')).toBeNaN();
    expect(deCentimos(1205)).toBe('12.05');
  });

  it('detecta importes positivos', () => {
    expect(esPositivo('0.00')).toBe(false);
    expect(esPositivo('0.01')).toBe(true);
    expect(esPositivo(null)).toBe(false);
  });

  it('pluraliza con o sin forma explícita', () => {
    expect(plural(1, 'matrícula')).toBe('1 matrícula');
    expect(plural(3, 'matrícula')).toBe('3 matrículas');
    expect(plural(2, 'sesión', 'sesiones')).toBe('2 sesiones');
  });
});

describe('reglas', () => {
  it('exige captura solo para Yape y Plin', () => {
    expect(requiereCaptura(' YAPE ')).toBe(true);
    expect(requiereCaptura('efectivo')).toBe(false);
  });
});

describe('listado', async () => {
  const { definirListado } = await import('../listado');
  const cursos = definirListado({
    api: 'academico/cursos',
    ruta: '/admin/academico/cursos',
    parametros: ['busqueda', 'estado', 'sort', 'per_page', 'page'],
    ordenPredeterminado: 'nombre',
  });

  it('deriva la consulta de la API, la exportación y los filtros aplicados', () => {
    const l = cursos.leer({ busqueda: ' ana ', estado: '', sort: '-precio', page: '2', per_page: '50', ajeno: 'x' });
    expect(l.rutaApi).toBe('academico/cursos?busqueda=ana&sort=-precio&per_page=50&page=2');
    expect(l.consultaExportacion).toBe('?busqueda=ana&sort=-precio');
    expect(l.actuales).toEqual({ busqueda: 'ana', sort: '-precio', per_page: '50' });
    expect(l.hayFiltros).toBe(true);
    expect(l.orden).toBe('-precio');
  });

  it('sin filtros, solo con orden o paginación, no hay filtros aplicados', () => {
    const l = cursos.leer({ sort: 'nombre', page: '3' });
    expect(l.hayFiltros).toBe(false);
    expect(cursos.leer({}).orden).toBe('nombre');
  });

  it('arma fichas quitables solo para los filtros con etiqueta, conservando el resto y volviendo a la página 1', () => {
    const l = cursos.leer({ busqueda: 'ana', estado: 'activo', sort: '-precio', page: '4' });
    expect(l.aplicados({ estado: (v) => `Estado: ${v}`, sort: () => 'nunca' })).toEqual([
      { etiqueta: 'Estado: activo', quitar: '/admin/academico/cursos?busqueda=ana&sort=-precio' },
    ]);
    expect(cursos.leer({ estado: 'activo' }).aplicados({ estado: (v) => v })[0]?.quitar).toBe('/admin/academico/cursos');
  });

  it('rechaza parámetros que solo pertenecen a la página', () => {
    expect(() => definirListado({ api: 'x', ruta: '/x', parametros: ['ver'] })).toThrow();
  });
});
