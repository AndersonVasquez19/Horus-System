import { estado } from '@/lib/panel/estados';
import { fecha, moneda, numero } from '@/lib/panel/formato';
import { cifra, textoCelda, TIPOS_REPORTE, type DatoResumen, type Reporte, type TipoReporte } from './definicion';

/** Lo que muestra el diálogo «Vista previa» y la hoja que se imprime: solo texto ya formateado. */
export interface VistaPreviaReporte {
  titulo: string;
  subtitulo: string;
  resumen: DatoResumen[];
  cabeceras: string[];
  filas: string[][];
}

const lote = (r: Reporte, unidad: string) => `Lote ${r.meta.lote} de ${r.meta.lotes} · ${numero(r.meta.total)} ${unidad}`;

/** Cifras del resumen de matrículas y de pagos; las usan las tarjetas de la página y la vista previa. */
export function resumenDe(reporte: Reporte): DatoResumen[] {
  if (reporte.familia === 'tabular') return reporte.resumen;
  const r = reporte.resumen;
  if (reporte.familia === 'cobranza') {
    return [
      { etiqueta: 'Obligaciones', valor: numero(cifra(r.obligaciones)) },
      { etiqueta: 'Total facturado', valor: moneda(String(r.total_facturado ?? '0')) },
      { etiqueta: 'Cobrado neto', valor: moneda(String(r.cobrado ?? '0')) },
      { etiqueta: 'Saldo pendiente', valor: moneda(String(r.saldo_pendiente ?? '0')) },
    ];
  }
  return [
    { etiqueta: 'Estudiantes', valor: numero(cifra(r.estudiantes)) },
    { etiqueta: 'Cursos', valor: numero(cifra(r.cursos)) },
    { etiqueta: 'Matrículas', valor: numero(cifra(r.matriculas)) },
    ...(r.ingresos !== undefined ? [{ etiqueta: 'Ingresos', valor: moneda(String(r.ingresos)) }] : []),
  ];
}

export function vistaPreviaDe(tipo: TipoReporte, reporte: Reporte): VistaPreviaReporte {
  const resumen = resumenDe(reporte);
  if (reporte.familia === 'tabular') {
    return {
      titulo: `Reporte de ${TIPOS_REPORTE[tipo]}`,
      subtitulo: lote(reporte, 'registros'),
      resumen,
      cabeceras: reporte.columnas.map((c) => c.titulo),
      filas: reporte.filas.map((f) => reporte.columnas.map((c, i) => textoCelda(c, f.celdas[i]))),
    };
  }
  if (reporte.familia === 'cobranza') {
    return {
      titulo: 'Reporte de Pagos',
      subtitulo: lote(reporte, 'obligaciones'),
      resumen,
      cabeceras: ['Matrícula', 'Estudiante', 'Curso', 'Total', 'Cobrado', 'Saldo', 'Estado'],
      filas: reporte.filas.map((f) => [
        `#${f.id}`,
        f.estudiante ?? '—',
        f.curso ? `${f.curso.codigo} · ${f.curso.nombre}` : '—',
        moneda(f.total),
        moneda(f.pagado),
        moneda(f.saldo),
        estado('cobro', f.estado).texto,
      ]),
    };
  }
  const montos = reporte.meta.montos !== false;
  return {
    titulo: 'Reporte de Matrículas',
    subtitulo: lote(reporte, 'coincidencias'),
    resumen,
    cabeceras: ['ID', 'Estudiante', 'Curso', 'Fecha', 'Estado', ...(montos ? ['Monto'] : [])],
    filas: reporte.filas.map((f) => [
      String(f.id),
      f.estudiante ?? '—',
      f.curso?.nombre ?? '—',
      fecha(f.fecha),
      estado('matricula', f.estado).texto,
      ...(montos ? [moneda(f.monto_pagado)] : []),
    ]),
  };
}
