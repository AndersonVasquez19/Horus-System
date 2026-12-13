import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Superficie base del panel: tarjeta blanca con borde fino. Nunca se anida una dentro de otra. */
export function Tarjeta({ className, children, ...props }: React.ComponentProps<'div'>) {
  return (
    <Card className={className} {...props}>
      {children}
    </Card>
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

/** Bloque titulado de una ficha o del tablero, basado en `Card` de shadcn/ui. */
export function Seccion({ id, titulo, descripcion, acciones, children, className, sinRelleno = false }: SeccionProps) {
  return (
    <Card asChild className={cn('overflow-hidden', className)}>
      <section aria-labelledby={id}>
        <CardHeader>
          <div className="min-w-0 flex-1 basis-40">
            <CardTitle id={id}>{titulo}</CardTitle>
            {descripcion ? <CardDescription>{descripcion}</CardDescription> : null}
          </div>
          {acciones ? <CardAction>{acciones}</CardAction> : null}
        </CardHeader>
        {sinRelleno ? <div className="mt-3">{children}</div> : <CardContent>{children}</CardContent>}
      </section>
    </Card>
  );
}

/** Pares término y valor de una ficha. */
export function ListaDatos({ filas, className }: { filas: readonly (readonly [string, ReactNode])[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-border text-sm', className)}>
      {filas.map(([termino, definicion]) => (
        <div key={termino} className="grid grid-cols-1 gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(9.5rem,1fr)_2fr] sm:items-baseline sm:gap-4">
          <dt className="text-muted-foreground">{termino}</dt>
          <dd className="min-w-0 font-medium break-words text-foreground">{definicion}</dd>
        </div>
      ))}
    </dl>
  );
}
