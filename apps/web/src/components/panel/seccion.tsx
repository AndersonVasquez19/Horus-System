import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Superficie base del panel: tarjeta blanca con borde fino. Nunca se anida una dentro de otra. */
export function Tarjeta({ className, children, ...props }: React.ComponentProps<'div'>) {
  return (
    <div className={cn('rounded-card border border-border bg-card shadow-card', className)} {...props}>
      {children}
    </div>
  );
}

interface SeccionProps {
  /** Id del h2, para `aria-labelledby`. */
  id: string;
  titulo: string;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
  /** El contenido llega a los bordes (tablas, listas con separadores). */
  sinRelleno?: boolean;
}

/** Bloque titulado de una ficha o del tablero. */
export function Seccion({ id, titulo, descripcion, acciones, children, className, sinRelleno = false }: SeccionProps) {
  return (
    <section aria-labelledby={id} className={cn('overflow-hidden rounded-card border border-border bg-card shadow-card', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0 flex-1 basis-40">
          <h2 id={id} className="text-base font-semibold text-foreground">{titulo}</h2>
          {descripcion ? <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-2 print:hidden">{acciones}</div> : null}
      </div>
      <div className={sinRelleno ? 'mt-3' : 'px-5 pt-3 pb-5'}>{children}</div>
    </section>
  );
}

/** Pares término y valor de una ficha. */
export function ListaDatos({ filas, className }: { filas: readonly (readonly [string, ReactNode])[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-border text-sm', className)}>
      {filas.map(([termino, definicion]) => (
        <div key={termino} className="grid grid-cols-1 gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(9rem,1fr)_2fr] sm:gap-4">
          <dt className="text-muted-foreground">{termino}</dt>
          <dd className="min-w-0 font-medium break-words text-foreground">{definicion}</dd>
        </div>
      ))}
    </dl>
  );
}
