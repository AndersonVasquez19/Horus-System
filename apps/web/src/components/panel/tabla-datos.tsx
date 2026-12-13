import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

/*
 * Tabla de datos del panel (Server Component), construida con las primitivas `Table` y `Card` de shadcn/ui.
 * En el celular cada fila se convierte en una tarjeta (la columna `principal` como título, el resto como pares
 * etiqueta y valor) sin duplicar el DOM. La columna de acciones (menú ⋯) queda fija al borde derecho al desplazar.
 */

export interface ColumnaTabla<T> {
  id: string;
  cabecera: string;
  celda: (fila: T) => ReactNode;
  /** Campo de orden de la API; si existe, la cabecera ordena por URL. */
  orden?: string;
  alinear?: 'derecha';
  /** Título de la tarjeta en el celular (normalmente el nombre o el código). Solo una. */
  principal?: boolean;
  /** No se muestra en la tarjeta del celular (dato secundario). */
  ocultarEnMovil?: boolean;
  /** Clases extra de la celda (anchos). */
  className?: string;
}

export interface OrdenTabla {
  /** Orden actual (`campo` o `-campo`). */
  actual: string;
  /** Ruta del listado. */
  ruta: string;
  /** Parámetros que se conservan al ordenar (sin `page`). */
  parametros: Record<string, string>;
}

interface TablaDatosProps<T> {
  /** Nombre de la tabla para lectores de pantalla y de la región desplazable: «Matrículas (42)». */
  titulo: string;
  columnas: readonly ColumnaTabla<T>[];
  filas: readonly T[];
  clave: (fila: T) => string | number;
  /** Menú de acciones de cada fila (normalmente `MenuFila`). */
  acciones?: (fila: T) => ReactNode;
  orden?: OrdenTabla;
  /** Pie de la tarjeta (paginación). */
  pie?: ReactNode;
  /** Sin tarjeta propia, para una tabla dentro de una `Seccion`. */
  plana?: boolean;
  /** Ancho mínimo en escritorio antes de desplazar. */
  anchoMinimo?: string;
}

function hrefOrden({ ruta, parametros }: OrdenTabla, sort: string): string {
  const qs = new URLSearchParams(parametros);
  qs.delete('page');
  qs.set('sort', sort);
  return `${ruta}?${qs.toString()}`;
}

function CabeceraOrdenable({ texto, campo, orden, derecha }: { texto: string; campo: string; orden: OrdenTabla; derecha: boolean }) {
  const activo = orden.actual.replace(/^-/, '') === campo;
  const desc = orden.actual.startsWith('-');
  const siguiente = activo && !desc ? `-${campo}` : campo;
  const Icono = !activo ? ChevronsUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <Link
      href={hrefOrden(orden, siguiente)}
      className={cn('inline-flex items-center gap-1 rounded-sm hover:text-foreground', activo && 'text-foreground', derecha && 'flex-row-reverse')}
    >
      {texto}
      <Icono className={cn('size-3.5 shrink-0', !activo && 'text-subtle-foreground')} aria-hidden="true" />
    </Link>
  );
}

export function TablaDatos<T>({ titulo, columnas, filas, clave, acciones, orden, pie, plana = false, anchoMinimo = '48rem' }: TablaDatosProps<T>) {
  const conAcciones = acciones !== undefined;

  const contenido = (
    <>
      <div className="overflow-x-auto focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-label={titulo}>
        <Table className="max-md:block md:min-w-(--ancho-tabla)" style={{ '--ancho-tabla': anchoMinimo } as React.CSSProperties}>
          <TableCaption className="sr-only">{titulo}</TableCaption>
          <TableHeader className="bg-muted/60 max-md:sr-only">
            <TableRow className="hover:bg-transparent">
              {columnas.map((col) => {
                const activo = orden !== undefined && col.orden !== undefined && orden.actual.replace(/^-/, '') === col.orden;
                const ariaSort = orden && col.orden ? (activo ? (orden.actual.startsWith('-') ? 'descending' : 'ascending') : 'none') : undefined;
                return (
                  <TableHead
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(col.alinear === 'derecha' && 'text-right', col.className)}
                  >
                    {orden && col.orden ? <CabeceraOrdenable texto={col.cabecera} campo={col.orden} orden={orden} derecha={col.alinear === 'derecha'} /> : col.cabecera}
                  </TableHead>
                );
              })}
              {conAcciones ? (
                <TableHead scope="col" className="sticky right-0 w-12 bg-muted/60 px-2">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {filas.map((fila) => (
              <TableRow
                key={clave(fila)}
                className={cn(
                  'group/fila',
                  'max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 max-md:px-4 max-md:py-3.5',
                )}
              >
                {columnas.map((col) => (
                  <TableCell
                    key={col.id}
                    data-etiqueta={col.cabecera}
                    className={cn(
                      'md:h-14',
                      col.alinear === 'derecha' && 'text-right tabular',
                      col.className,
                      // Tarjeta del celular.
                      'max-md:col-start-1 max-md:p-0',
                      col.principal
                        ? 'max-md:row-start-1 max-md:font-medium'
                        : 'max-md:flex max-md:items-baseline max-md:gap-3 max-md:text-left max-md:before:w-28 max-md:before:shrink-0 max-md:before:text-muted-foreground max-md:before:content-[attr(data-etiqueta)]',
                      col.ocultarEnMovil && 'max-md:hidden',
                    )}
                  >
                    {col.celda(fila)}
                  </TableCell>
                ))}
                {conAcciones ? (
                  <TableCell className="sticky right-0 w-12 bg-card px-2 py-2 text-right transition-colors duration-150 group-hover/fila:bg-[color-mix(in_srgb,var(--panel-accent)_60%,var(--panel-card))] max-md:col-start-2 max-md:row-start-1 max-md:bg-transparent max-md:p-0">
                    {acciones(fila)}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {pie}
    </>
  );

  if (plana) return <div className="overflow-hidden bg-card">{contenido}</div>;

  return <Card className="overflow-hidden">{contenido}</Card>;
}
