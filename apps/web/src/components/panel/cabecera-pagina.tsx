import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

export interface Miga {
  etiqueta: string;
  href?: string;
}

interface CabeceraPaginaProps {
  titulo: string;
  descripcion?: ReactNode;
  /** Solo en pantallas de detalle: el camino de vuelta al listado. La sección ya la nombra la barra superior. */
  migas?: readonly Miga[];
  /** Una acción principal (botón primario) y, como mucho, un par de secundarias. */
  acciones?: ReactNode;
  /** Datos de contexto bajo el título (estado, código, fechas). */
  meta?: ReactNode;
}

/** Título de la pantalla (h1): el único de la página. */
export function CabeceraPagina({ titulo, descripcion, migas, acciones, meta }: CabeceraPaginaProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-3xl">
        {migas && migas.length > 0 ? (
          <nav aria-label="Ruta de navegación" className="mb-2">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
              {migas.map((miga, indice) => (
                <li key={`${miga.etiqueta}-${indice}`} className="flex items-center gap-1">
                  {indice > 0 ? <ChevronRight className="size-3.5 text-subtle-foreground" aria-hidden="true" /> : null}
                  {miga.href ? (
                    <Link href={miga.href} className="rounded-sm underline-offset-4 hover:text-foreground hover:underline">
                      {miga.etiqueta}
                    </Link>
                  ) : (
                    <span aria-current="page">{miga.etiqueta}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-[-0.015em] text-balance text-foreground">{titulo}</h1>
        {descripcion ? <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{descripcion}</p> : null}
        {meta ? <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{meta}</div> : null}
      </div>
      {acciones ? <div className="flex flex-wrap items-center gap-2 print:hidden">{acciones}</div> : null}
    </header>
  );
}
