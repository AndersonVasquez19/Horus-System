import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Para un enlace que debe verse como un botón secundario. */
export const CLASE_ENLACE_BOTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-panel-border bg-panel-surface px-4 py-2.5 text-sm font-semibold text-panel-text outline-offset-2 transition hover:bg-academico-50 focus-visible:outline-2 focus-visible:outline-academico-700';

/*
 * Piezas comunes de las pestañas de las fichas en modal (curso y estudiante): todas se leen igual (título y explicación a la izquierda, acciones a
 * la derecha y el contenido debajo, con el mismo aire).
 */

export function BloqueFicha({ id, titulo, descripcion, insignia, acciones, children, sinRelleno = false }: {
  id: string;
  titulo: string;
  descripcion?: ReactNode;
  insignia?: ReactNode;
  acciones?: ReactNode;
  children?: ReactNode;
  /** El contenido llega hasta los bordes (tablas). */
  sinRelleno?: boolean;
}) {
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-xl border border-panel-border bg-panel-surface shadow-sm">
      <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={id} className="font-heading text-lg font-semibold text-panel-text">{titulo}</h3>
            {insignia}
          </div>
          {descripcion ? <p className="mt-1 text-sm text-panel-muted">{descripcion}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 flex-wrap items-center gap-2">{acciones}</div> : null}
      </div>
      {children ? <div className={`border-t border-panel-border empty:hidden ${sinRelleno ? '' : 'space-y-4 p-5 sm:p-6'}`}>{children}</div> : null}
    </section>
  );
}

/** Una cifra destacada del resumen de una ficha. */
export function CifraFicha({ icono: Icono, termino, valor, children }: { icono: LucideIcon; termino: string; valor: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-panel-border bg-panel-surface p-4 shadow-sm sm:p-5">
      <p className="flex items-center gap-2 text-sm text-panel-muted">
        <Icono className="h-4 w-4 shrink-0 text-academico-700" aria-hidden="true" />
        {termino}
      </p>
      <p className="mt-2 break-words font-heading text-xl font-semibold tabular-nums text-panel-text sm:text-2xl">{valor}</p>
      {children}
    </div>
  );
}

/** Sin datos: se explica qué falta y, si se puede, cómo empezar. */
export function VacioFicha({ icono, titulo, texto, accion }: { icono: ReactNode; titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-panel-bg text-panel-muted">{icono}</span>
      <p className="mt-3 font-heading text-base font-semibold text-panel-text">{titulo}</p>
      <p className="mt-1 max-w-md text-sm text-panel-muted">{texto}</p>
      {accion ? <div className="mt-5">{accion}</div> : null}
    </div>
  );
}
