'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface PestanaEnlace {
  id: string;
  etiqueta: string;
  href: string;
  /** Cantidad junto a la etiqueta. */
  cantidad?: number;
}

/**
 * Navegación segmentada entre vistas de una misma pantalla (cada pestaña es una URL). Son enlaces, no un `tablist`:
 * cambiar de pestaña navega, así que se anuncia con `aria-current="page"`. En pantallas estrechas la fila se desliza y,
 * al cargar, se desplaza hasta la pestaña activa para que nunca quede oculta fuera del borde.
 */
export function PestanasEnlace({ etiqueta, pestanas, activa, className }: { etiqueta: string; pestanas: readonly PestanaEnlace[]; activa: string; className?: string }) {
  const fila = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = fila.current;
    const enlace = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !enlace) return;
    // Solo la fila horizontal: `scrollIntoView` movería también la página.
    const fuera = enlace.offsetLeft < nav.scrollLeft || enlace.offsetLeft + enlace.offsetWidth > nav.scrollLeft + nav.clientWidth;
    if (fuera) nav.scrollLeft = enlace.offsetLeft - (nav.clientWidth - enlace.offsetWidth) / 2;
  }, [activa]);

  return (
    <nav ref={fila} aria-label={etiqueta} className={cn('relative -mb-px overflow-x-auto border-b border-border [scrollbar-width:thin] print:hidden', className)}>
      <ul className="flex gap-1">
        {pestanas.map((p) => {
          const actual = p.id === activa;
          return (
            <li key={p.id} className="shrink-0">
              <Link
                href={p.href}
                aria-current={actual ? 'page' : undefined}
                className={cn(
                  'inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:-outline-offset-2',
                  actual ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground',
                )}
              >
                {p.etiqueta}
                {p.cantidad !== undefined ? (
                  <span className={cn('rounded-full px-1.5 text-xs leading-5 tabular', actual ? 'bg-primary-soft text-primary' : 'bg-muted text-muted-foreground')}>
                    {p.cantidad}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
