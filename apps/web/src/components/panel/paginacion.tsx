import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { numero } from '@/lib/panel/formato';
import { cn } from '@/lib/utils';

export interface MetaListado {
  pagina: number;
  por_pagina: number;
  total: number;
  paginas: number;
  orden: string;
  filtros: Record<string, string | boolean>;
}

interface PaginacionProps {
  meta: MetaListado;
  ruta: string;
  /** Parámetros actuales que se conservan al cambiar de página. */
  parametros: Record<string, string>;
  /** Fuera de una tarjeta: sin borde superior. */
  suelta?: boolean;
  /** «Página» (por omisión) o «Lote» en los reportes. */
  unidad?: 'Página' | 'Lote';
}

function href(ruta: string, parametros: Record<string, string>, pagina: number): string {
  const busqueda = new URLSearchParams(parametros);
  if (pagina > 1) busqueda.set('page', String(pagina));
  else busqueda.delete('page');
  const texto = busqueda.toString();
  return texto ? `${ruta}?${texto}` : ruta;
}

function Paso({ destino, rel, children }: { destino: string | null; rel: 'prev' | 'next'; children: React.ReactNode }) {
  if (destino === null) {
    return (
      <Button variant="outline" size="sm" disabled aria-disabled="true">
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={destino} rel={rel}>
        {children}
      </Link>
    </Button>
  );
}

export function Paginacion({ meta, ruta, parametros, suelta = false, unidad = 'Página' }: PaginacionProps) {
  const desde = meta.total === 0 ? 0 : (meta.pagina - 1) * meta.por_pagina + 1;
  const hasta = Math.min(meta.pagina * meta.por_pagina, meta.total);
  const paginas = Math.max(1, meta.paginas);

  return (
    <nav aria-label="Paginación" className={cn('flex flex-wrap items-center justify-between gap-3 print:hidden', suelta ? 'py-1' : 'border-t border-border px-4 py-3')}>
      <p className="text-sm text-muted-foreground tabular">
        {meta.total === 0 ? 'Sin resultados' : `${desde}–${hasta} de ${numero(meta.total)}`}
      </p>
      <div className="flex items-center gap-2">
        <Paso destino={meta.pagina > 1 ? href(ruta, parametros, meta.pagina - 1) : null} rel="prev">
          <ChevronLeft aria-hidden="true" />
          Anterior
        </Paso>
        <span className="px-1 text-sm whitespace-nowrap text-muted-foreground tabular max-sm:sr-only">
          {unidad} {meta.pagina} de {paginas}
        </span>
        <Paso destino={meta.pagina < meta.paginas ? href(ruta, parametros, meta.pagina + 1) : null} rel="next">
          Siguiente
          <ChevronRight aria-hidden="true" />
        </Paso>
      </div>
    </nav>
  );
}
