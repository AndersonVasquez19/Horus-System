import { CompartirCurso } from '@/components/academico/acciones-curso';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, moneda, numero } from '@/lib/panel/formato';

const BLOQUE = 'rounded-xl border border-panel-border bg-panel-surface p-4 shadow-sm';
const TITULO = 'font-heading text-base font-semibold text-panel-text';

function Datos({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="mt-3 space-y-2.5 text-sm">
      {filas.map(([termino, definicion]) => (
        <div key={termino} className="grid grid-cols-3 gap-2">
          <dt className="text-panel-muted">{termino}</dt>
          <dd className="col-span-2 font-medium text-panel-text">{definicion}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pestaña «Resumen»: datos académicos, precio y cupos, y lo que se comparte con quien pide informes. */
export function ResumenCurso({ curso }: { curso: CursoDetalle }) {
  const ocupados = Math.max(0, curso.cupos_maximos - curso.cupos_disponibles);
  const porcentaje = curso.cupos_maximos > 0 ? Math.min(100, Math.round((ocupados / curso.cupos_maximos) * 100)) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="ficha-datos" className={BLOQUE}>
          <h3 id="ficha-datos" className={TITULO}>Datos académicos</h3>
          <Datos
            filas={[
              ['Categoría', etiqueta('categoria', curso.categoria)],
              ['Modalidad', etiqueta('modalidad', curso.modalidad)],
              ['Duración', `${numero(curso.duracion_horas)} horas`],
              ['Horario', curso.horario || '—'],
            ]}
          />
          {curso.descripcion ? (
            <div className="mt-4 border-t border-panel-border pt-3">
              <h4 className="text-sm font-semibold text-panel-text">Descripción</h4>
              <p className="mt-1 whitespace-pre-line text-sm text-panel-muted">{curso.descripcion}</p>
            </div>
          ) : null}
        </section>

        <div className="space-y-4">
          <section aria-labelledby="ficha-cupos" className={BLOQUE}>
            <h3 id="ficha-cupos" className={TITULO}>Precio y cupos</h3>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-panel-text">{moneda(curso.precio)}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-panel-border" aria-hidden="true">
              <div className="h-full rounded-full bg-academico-600" style={{ width: `${porcentaje}%` }} />
            </div>
            <p className="mt-2 text-sm text-panel-muted">
              {numero(ocupados)} ocupados · {numero(curso.cupos_disponibles)} libres · {numero(curso.cupos_maximos)} en total
            </p>
          </section>

          {!curso.eliminado ? (
            <section aria-labelledby="ficha-compartir" className={BLOQUE}>
              <h3 id="ficha-compartir" className={TITULO}>Compartir</h3>
              <div className="mt-3">
                <CompartirCurso curso={curso} />
              </div>
            </section>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-panel-muted">
        Registrado el {fecha(curso.creado_en)} · Última actualización el {fecha(curso.actualizado_en)}
      </p>
    </div>
  );
}
