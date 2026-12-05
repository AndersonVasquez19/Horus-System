import type { ReactNode } from 'react';
import type { Tono } from '@/lib/panel/estados';
import { cn } from '@/lib/utils';
import { PUNTO_TONO } from '@/components/panel/etiqueta-estado';

export interface EventoLinea {
  id: string | number;
  titulo: ReactNode;
  /** Fecha ya formateada. */
  cuando: string;
  /** Fecha ISO para `<time dateTime>`. */
  fechaIso?: string;
  detalle?: ReactNode;
  autor?: string;
  tono?: Tono;
}


/** Historial en orden (cambios de una matrícula, gestión de una reclamación, auditoría). */
export function LineaTiempo({ eventos, etiqueta }: { eventos: readonly EventoLinea[]; etiqueta: string }) {
  return (
    <ol aria-label={etiqueta} className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border">
      {eventos.map((e) => (
        <li key={e.id} className="relative pl-6">
          <span className={cn('absolute top-1.5 left-0 size-[11px] rounded-full ring-4 ring-card', PUNTO_TONO[e.tono ?? 'neutro'])} aria-hidden="true" />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-sm font-medium text-foreground">{e.titulo}</p>
            <time dateTime={e.fechaIso} className="text-xs text-muted-foreground tabular">{e.cuando}</time>
          </div>
          {e.detalle ? <div className="mt-1 text-sm text-muted-foreground">{e.detalle}</div> : null}
          {e.autor ? <p className="mt-1 text-xs text-subtle-foreground">{e.autor}</p> : null}
        </li>
      ))}
    </ol>
  );
}
