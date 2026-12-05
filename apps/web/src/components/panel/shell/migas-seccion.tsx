'use client';

import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { ATAJOS_EXTRA, NAVEGACION, estaActiva } from '@/lib/panel/navegacion';

/** Grupo y sección de la ruta actual según el menú (la entrada más específica gana). */
function ubicar(ruta: string): { grupo?: string; etiqueta: string; exacta: boolean } | null {
  const candidatos = [
    ...NAVEGACION.flatMap((g) => g.elementos.map((e) => ({ e, grupo: g.etiqueta }))),
    ...ATAJOS_EXTRA.map((e) => ({ e, grupo: undefined })),
  ].filter(({ e }) => estaActiva(e, ruta));
  const elegido = candidatos.sort((a, b) => b.e.href.length - a.e.href.length)[0];
  return elegido ? { grupo: elegido.grupo, etiqueta: elegido.e.etiqueta, exacta: ruta === elegido.e.href } : null;
}

/**
 * Dónde está la persona dentro del panel (grupo › sección), en la barra superior. El detalle de cada página (una
 * matrícula, una convocatoria) y sus enlaces los pone la cabecera de cada página, para no repetir enlaces del menú.
 */
export function MigasSeccion() {
  const ubicacion = ubicar(usePathname());
  if (!ubicacion) return null;
  return (
    <nav aria-label="Sección actual" className="min-w-0 max-md:hidden">
      <ol className="flex items-center gap-1.5 text-sm">
        {ubicacion.grupo ? (
          <li className="flex items-center gap-1.5 text-muted-foreground">
            {ubicacion.grupo}
            <ChevronRight className="size-3.5 text-subtle-foreground" aria-hidden="true" />
          </li>
        ) : null}
        <li className="min-w-0 truncate font-medium text-foreground">
          <span aria-current={ubicacion.exacta ? 'page' : 'location'}>{ubicacion.etiqueta}</span>
        </li>
      </ol>
    </nav>
  );
}
