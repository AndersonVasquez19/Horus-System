import type { ReactNode } from 'react';

/*
 * Piezas comunes de las pestañas de la ficha del curso: todas se leen igual (título y explicación a la izquierda, acciones a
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
