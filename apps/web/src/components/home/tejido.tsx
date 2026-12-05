import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Piezas del mundo «Tejido cajamarquino»: el sello (rombo escalonado, como se teje punto a punto en una manta), la
 * franja de listas que separa las secciones y el encabezado de sección. Son decorativas: llevan `aria-hidden`.
 */

export function SelloTejido({ className, tono = 'oro' }: { className?: string; tono?: 'oro' | 'tinta' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      className={cn('h-6 w-6 shrink-0', tono === 'oro' ? 'text-gold' : 'text-ink', className)}
    >
      <g fill="currentColor">
        <rect x="10" y="0" width="4" height="3" />
        <rect x="7" y="3" width="10" height="3" />
        <rect x="4" y="6" width="5" height="3" />
        <rect x="15" y="6" width="5" height="3" />
        <rect x="1" y="9" width="5" height="6" />
        <rect x="18" y="9" width="5" height="6" />
        <rect x="10" y="10" width="4" height="4" />
        <rect x="4" y="15" width="5" height="3" />
        <rect x="15" y="15" width="5" height="3" />
        <rect x="7" y="18" width="10" height="3" />
        <rect x="10" y="21" width="4" height="3" />
      </g>
    </svg>
  );
}

/** Franja de listas de manta: borde superior o inferior de un campo azul. */
export function FranjaManta({ className, conTrama = false }: { className?: string; conTrama?: boolean }) {
  return (
    <div aria-hidden="true" className={cn('w-full', className)}>
      <div className="h-4 w-full listas-manta" />
      {conTrama && <div className="h-6 w-full bg-ink-dark trama-rombos opacity-70" />}
    </div>
  );
}

/** Encabezado de sección: el sello sobre el título y, a la derecha en escritorio, la acción. Sin etiquetas sobre el título. */
export function EncabezadoSeccion({
  id,
  titulo,
  children,
  oscuro = false,
  accion,
  sello = true,
  className,
}: {
  id: string;
  titulo: string;
  children?: ReactNode;
  oscuro?: boolean;
  accion?: ReactNode;
  /** Sin sello, para variar la entrada de las secciones y que no se repita la misma en toda la página. */
  sello?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12', className)}>
      <div className="max-w-2xl">
        {sello && <SelloTejido className="mb-8 h-8 w-8" tono={oscuro ? 'oro' : 'tinta'} />}
        <h2
          id={id}
          className={cn(
            'font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-balance',
            oscuro ? 'text-white' : 'text-ink',
          )}
        >
          {titulo}
        </h2>
        {children && (
          <div
            className={cn(
              'mt-4 text-base sm:text-lg leading-relaxed text-pretty',
              oscuro ? 'text-sobre-tinta' : 'text-tinta-suave',
            )}
          >
            {children}
          </div>
        )}
      </div>
      {accion && <div className="shrink-0">{accion}</div>}
    </div>
  );
}
