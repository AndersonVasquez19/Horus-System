import Link from 'next/link';
import type { ReactNode } from 'react';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { fecha, moneda } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import {
  dominioDeColumna,
  esColumnaNumerica,
  textoCelda,
  TIPOS_REPORTE,
  type ColumnaTabular,
  type FilaCobranza,
  type FilaMatriculas,
  type FilaTabular,
  type Reporte,
  type TipoReporte,
} from './definicion';

const enlaceMatricula = (id: number, texto: string) => (
  <Link href={rutas.matriculas.detalle(id)} className="font-medium text-foreground hover:text-primary">
    {texto}
  </Link>
);

const nombreCurso = (curso: { codigo: string; nombre: string } | null) =>
  curso ? (
    <div className="min-w-0">
      <p className="text-foreground">{curso.nombre}</p>
      <p className="font-panel-mono text-xs text-muted-foreground">{curso.codigo}</p>
    </div>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

const importe = (valor: string | null, clase = 'text-muted-foreground') => <span className={`whitespace-nowrap tabular ${clase}`}>{moneda(valor)}</span>;

function columnasMatriculas(montos: boolean): ColumnaTabla<FilaMatriculas>[] {
  return [
    { id: 'estudiante', cabecera: 'Estudiante', principal: true, celda: (f) => enlaceMatricula(f.id, f.estudiante ?? 'Estudiante no disponible') },
    { id: 'curso', cabecera: 'Curso', celda: (f) => nombreCurso(f.curso) },
    { id: 'fecha', cabecera: 'Fecha', celda: (f) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(f.fecha)}</span> },
    { id: 'estado', cabecera: 'Estado', celda: (f) => <EtiquetaEstado dominio="matricula" valor={f.estado} /> },
    ...(montos ? [{ id: 'monto', cabecera: 'Monto', alinear: 'derecha' as const, celda: (f: FilaMatriculas) => importe(f.monto_pagado) }] : []),
  ];
}

const COLUMNAS_COBRANZA: ColumnaTabla<FilaCobranza>[] = [
  {
    id: 'estudiante',
    cabecera: 'Estudiante',
    principal: true,
    celda: (f) => (
      <div className="min-w-0">
        {enlaceMatricula(f.id, f.estudiante ?? `Matrícula #${f.id}`)}
        <p className="text-xs text-muted-foreground">
          Matrícula #{f.id}
          {f.dni ? <> · DNI <span className="font-panel-mono">{f.dni}</span></> : null}
        </p>
      </div>
    ),
  },
  { id: 'curso', cabecera: 'Curso', celda: (f) => nombreCurso(f.curso) },
  { id: 'total', cabecera: 'Total', alinear: 'derecha', celda: (f) => importe(f.total) },
  { id: 'pagado', cabecera: 'Cobrado', alinear: 'derecha', celda: (f) => importe(f.pagado, 'text-success-fg') },
  { id: 'saldo', cabecera: 'Saldo', alinear: 'derecha', celda: (f) => importe(f.saldo, 'font-medium text-foreground') },
  { id: 'estado', cabecera: 'Estado', celda: (f) => <EtiquetaEstado dominio="cobro" valor={f.estado} /> },
];

/** Columnas descritas por Laravel: la primera es la principal (y lleva el enlace de la fila, si hay). */
function columnasTabulares(columnas: readonly ColumnaTabular[]): ColumnaTabla<FilaTabular>[] {
  return columnas.map((columna, i) => {
    const dominio = dominioDeColumna(columna);
    return {
      id: `c${i}`,
      cabecera: columna.titulo,
      principal: i === 0,
      alinear: esColumnaNumerica(columna) ? 'derecha' : undefined,
      celda: (fila) => {
        const valor = fila.celdas[i];
        if (dominio && valor !== null && valor !== undefined && valor !== '') return <EtiquetaEstado dominio={dominio} valor={String(valor)} />;
        const texto = textoCelda(columna, valor);
        if (i === 0 && fila.enlace) {
          return (
            <Link href={fila.enlace} className="font-medium text-foreground hover:text-primary">
              {texto}
            </Link>
          );
        }
        return <span className={i === 0 ? 'font-medium text-foreground' : `text-muted-foreground ${esColumnaNumerica(columna) ? 'whitespace-nowrap tabular' : ''}`}>{texto}</span>;
      },
    };
  });
}

/** Una sola tabla para los cinco tipos: cambian las columnas, no la tabla ni la paginación por lotes. */
export function TablaReporte({ tipo, reporte, pie }: { tipo: TipoReporte; reporte: Reporte; pie: ReactNode }) {
  const titulo = `${TIPOS_REPORTE[tipo]} (${reporte.meta.total}) · lote ${reporte.meta.lote} de ${reporte.meta.lotes}`;
  if (reporte.familia === 'tabular') {
    return <TablaDatos titulo={titulo} columnas={columnasTabulares(reporte.columnas)} filas={reporte.filas} clave={(f) => f.clave} pie={pie} />;
  }
  if (reporte.familia === 'cobranza') {
    return <TablaDatos titulo={titulo} columnas={COLUMNAS_COBRANZA} filas={reporte.filas} clave={(f) => f.obligacion} pie={pie} anchoMinimo="52rem" />;
  }
  return <TablaDatos titulo={titulo} columnas={columnasMatriculas(reporte.meta.montos !== false)} filas={reporte.filas} clave={(f) => f.id} pie={pie} />;
}
