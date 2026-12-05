import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * Tabla de datos del panel (Server Component). Se define por columnas: cada columna sabe pintar su celda a partir de
 * la fila, así que las páginas ya no repiten <th>/<td> ni clases. En el celular cada fila se convierte en una tarjeta
 * (la columna `principal` como título, el resto como pares etiqueta y valor) sin duplicar el DOM. La columna de
 * acciones (menú ⋯) queda fija al borde derecho cuando la tabla se desplaza.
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

  return (
    <div className={cn('overflow-hidden bg-card', !plana && 'rounded-card border border-border shadow-card')}>
      <div className="overflow-x-auto focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-label={titulo}>
        <table className="w-full text-left text-sm max-md:block md:min-w-(--ancho-tabla)" style={{ '--ancho-tabla': anchoMinimo } as React.CSSProperties}>
          <caption className="sr-only">{titulo}</caption>
          <thead className="border-b border-border bg-muted/60 max-md:sr-only">
            <tr>
              {columnas.map((col) => {
                const activo = orden !== undefined && col.orden !== undefined && orden.actual.replace(/^-/, '') === col.orden;
                const ariaSort = orden && col.orden ? (activo ? (orden.actual.startsWith('-') ? 'descending' : 'ascending') : 'none') : undefined;
                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn('h-10 px-4 text-xs font-medium whitespace-nowrap text-muted-foreground', col.alinear === 'derecha' && 'text-right', col.className)}
                  >
                    {orden && col.orden ? <CabeceraOrdenable texto={col.cabecera} campo={col.orden} orden={orden} derecha={col.alinear === 'derecha'} /> : col.cabecera}
                  </th>
                );
              })}
              {conAcciones ? (
                <th scope="col" className="sticky right-0 w-12 bg-muted/60 px-2">
                  <span className="sr-only">Acciones</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border max-md:block">
            {filas.map((fila) => (
              <tr
                key={clave(fila)}
                className={cn(
                  'group/fila transition-colors duration-150 hover:bg-accent/60',
                  'max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 max-md:px-4 max-md:py-3.5',
                )}
              >
                {columnas.map((col) => (
                  <td
                    key={col.id}
                    data-etiqueta={col.cabecera}
                    className={cn(
                      'px-4 py-3 align-middle text-foreground md:h-14',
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
                  </td>
                ))}
                {conAcciones ? (
                  <td className="sticky right-0 w-12 bg-card px-2 py-2 text-right align-middle transition-colors duration-150 group-hover/fila:bg-[color-mix(in_srgb,var(--panel-accent)_60%,var(--panel-card))] max-md:col-start-2 max-md:row-start-1 max-md:bg-transparent max-md:p-0">
                    {acciones(fila)}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pie}
    </div>
  );
}
