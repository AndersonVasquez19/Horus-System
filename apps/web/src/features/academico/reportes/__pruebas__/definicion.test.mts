import { describe, expect, it } from 'vitest';
import { consultaReporte, interpretarReporte, opcionesEstadoDe, rutaDeTipo, textoCelda, tipoDeUrl } from '../definicion';
import { vistaPreviaDe } from '../vista-previa';

const META = { lote: 1, lotes: 3, tamano_lote: 50, total: 120, filtros: {} };

describe('tipo de reporte en la dirección', () => {
  it('«pagos» es la cobranza de la API; lo desconocido vuelve a matrículas', () => {
    expect(tipoDeUrl('pagos')).toBe('cobranza');
    expect(tipoDeUrl('cobranza')).toBe('cobranza');
    expect(tipoDeUrl('certificados')).toBe('certificados');
    expect(tipoDeUrl('constructor')).toBe('matriculas');
    expect(tipoDeUrl('')).toBe('matriculas');
  });

  it('la ruta de cada tipo usa el nombre de la dirección', () => {
    expect(rutaDeTipo('matriculas')).toBe('/admin/academico/reportes');
    expect(rutaDeTipo('cobranza')).toBe('/admin/academico/reportes?tipo=pagos');
    expect(rutaDeTipo('ediciones')).toBe('/admin/academico/reportes?tipo=ediciones');
  });
});

describe('consultaReporte', () => {
  const parametros = { tipo: 'pagos', busqueda: ' Ana ', page: '3', sort: 'x', ver: '1', estado: '' };

  it('traduce el tipo, recorta, descarta lo ajeno y manda el lote como «lote»', () => {
    expect(consultaReporte(parametros, true)).toBe('?tipo=cobranza&busqueda=Ana&lote=3');
    expect(consultaReporte(parametros, false)).toBe('?tipo=cobranza&busqueda=Ana');
  });

  it('el primer lote no viaja y sin filtros no hay consulta', () => {
    expect(consultaReporte({ page: '1' }, true)).toBe('');
    expect(consultaReporte({ page: 'abc' }, true)).toBe('');
  });
});

describe('estados y celdas', () => {
  it('cada tipo filtra por su dominio; pagos sin «sin cobro» y sin matrícula no tiene estado', () => {
    expect(opcionesEstadoDe('matriculas')).toEqual({ pendiente: 'Pendiente', pagada: 'Pagada', anulada: 'Anulada' });
    expect(opcionesEstadoDe('cobranza')).not.toHaveProperty('sin_obligacion');
    expect(opcionesEstadoDe('estudiantes_sin_matricula')).toBeNull();
  });

  it('formatea cada columna tabular según su tipo', () => {
    expect(textoCelda({ titulo: 'Estado', formato: 'estado_edicion' }, 'en_curso')).toBe('En curso');
    expect(textoCelda({ titulo: 'Estado', formato: 'estado_certificado' }, 'anulado')).toBe('Anulado');
    expect(textoCelda({ titulo: 'Inicio', formato: 'fecha' }, '')).toBe('—');
    expect(textoCelda({ titulo: 'Nombre', formato: 'texto' }, null)).toBe('—');
    expect(textoCelda({ titulo: 'Cupos', formato: 'numero' }, 8)).toBe('8');
  });
});

describe('vista previa', () => {
  it('tabular: cabeceras y filas salen de las columnas de Laravel', () => {
    const reporte = interpretarReporte('certificados', {
      data: [{ clave: 'a', enlace: null, celdas: ['HORUS-1', 'anulado'] }],
      columnas: [{ titulo: 'Código', formato: 'texto' }, { titulo: 'Estado', formato: 'estado_certificado' }],
      resumen: [{ etiqueta: 'Emitidos', valor: '4' }],
      meta: META,
    });
    expect(vistaPreviaDe('certificados', reporte)).toEqual({
      titulo: 'Reporte de Certificados',
      subtitulo: 'Lote 1 de 3 · 120 registros',
      resumen: [{ etiqueta: 'Emitidos', valor: '4' }],
      cabeceras: ['Código', 'Estado'],
      filas: [['HORUS-1', 'Anulado']],
    });
  });

  it('matrículas sin permiso de montos no lleva la columna Monto', () => {
    const reporte = interpretarReporte('matriculas', {
      data: [{ id: 7, estudiante: null, curso: null, fecha: '2026-11-19', estado: 'pagada', monto_pagado: null }],
      resumen: { estudiantes: 1, cursos: 1, matriculas: 1 },
      meta: { ...META, montos: false },
    });
    const vista = vistaPreviaDe('matriculas', reporte);
    expect(vista.cabeceras).toEqual(['ID', 'Estudiante', 'Curso', 'Fecha', 'Estado']);
    expect(vista.filas[0]).toEqual(['7', '—', '—', expect.stringContaining('2026'), 'Pagada']);
    expect(vista.resumen.map((d) => d.etiqueta)).toEqual(['Estudiantes', 'Cursos', 'Matrículas']);
  });

  it('un resumen tabular que no es lista no rompe la página', () => {
    const reporte = interpretarReporte('ediciones', { data: [], resumen: {}, meta: META });
    expect(reporte.familia === 'tabular' && reporte.resumen).toEqual([]);
  });
});
