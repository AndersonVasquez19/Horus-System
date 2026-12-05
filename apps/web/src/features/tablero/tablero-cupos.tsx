import Link from 'next/link';
import type { ResumenAcademico } from '@/features/academico/tipos';
import { LeyendaCupos, RejillaCupos } from '@/components/panel/rejilla-cupos';
import { plural } from '@/lib/panel/formato';
import { CUPOS_CASI_LLENOS_PCT } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';

type Cupo = NonNullable<NonNullable<ResumenAcademico['academico']>['cupos']>[number];

const COLUMNAS = [
  { id: 'disponibles', titulo: 'Con cupos', vacio: 'Ninguna con cupos holgados.' },
  { id: 'casi', titulo: 'Casi llenas', vacio: 'Ninguna cerca del límite.' },
  { id: 'llenas', titulo: 'Llenas', vacio: 'Ninguna llena.' },
] as const;

function columna(c: Cupo): (typeof COLUMNAS)[number]['id'] {
  if (c.libres <= 0) return 'llenas';
  return c.maximo > 0 && (c.ocupados / c.maximo) * 100 >= CUPOS_CASI_LLENOS_PCT ? 'casi' : 'disponibles';
}

/**
 * Convocatorias abiertas o en curso agrupadas por ocupación, con la rejilla de asientos de cada una. Es de solo
 * lectura: cada tarjeta lleva a su convocatoria.
 */
export function TableroCupos({ cupos }: { cupos: readonly Cupo[] }) {
  return (
    <section aria-labelledby="titulo-cupos" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="titulo-cupos" className="text-base font-semibold text-foreground">Cupos por convocatoria</h2>
          <p className="text-sm text-muted-foreground">Convocatorias abiertas o en curso.</p>
        </div>
        {cupos.length > 0 ? <LeyendaCupos sinDesglose /> : null}
      </div>

      {cupos.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-sm text-muted-foreground">
          No hay convocatorias abiertas ni en curso.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNAS.map((col) => {
            const grupo = cupos.filter((c) => columna(c) === col.id);
            const idTitulo = `cupos-${col.id}`;
            return (
              <div key={col.id} className="rounded-card bg-muted/60 p-2">
                <h3 id={idTitulo} className="flex items-center justify-between px-2 pt-1 pb-2 text-sm font-medium text-foreground">
                  {col.titulo}
                  <span className="rounded-full bg-card px-2 text-xs leading-5 text-muted-foreground tabular shadow-card">{grupo.length}</span>
                </h3>
                {grupo.length === 0 ? (
                  <p className="px-2 pb-3 text-xs text-subtle-foreground">{col.vacio}</p>
                ) : (
                  <ul aria-labelledby={idTitulo} className="space-y-2">
                    {grupo.map((c) => (
                      <li key={c.identificador}>
                        <Link
                          href={rutas.convocatorias.detalle(c.identificador)}
                          className="block rounded-control border border-border bg-card p-3 shadow-card transition-colors duration-150 hover:border-border-strong"
                        >
                          <span className="block truncate text-sm font-medium text-foreground">{c.curso ?? 'Curso sin nombre'}</span>
                          <span className="block font-panel-mono text-xs text-muted-foreground">{c.codigo}</span>
                          <RejillaCupos className="mt-3" cupos={c.maximo} pagadas={c.ocupados} pendientes={0} sinDesglose tamano="md" />
                          <span className="mt-2 block text-xs text-muted-foreground tabular">
                            {c.libres <= 0 ? 'Sin cupos libres' : plural(c.libres, 'cupo libre', 'cupos libres')}
                            {` de ${c.maximo}`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
