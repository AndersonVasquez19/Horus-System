import { Banknote, Clock, MonitorSmartphone, Users } from 'lucide-react';
import { CompartirCurso } from '@/components/academico/acciones-curso';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, moneda, numero } from '@/lib/panel/formato';
import { BloqueFicha, CifraFicha } from '@/components/shared/ficha/bloque';

/** Pestaña «Resumen»: las cifras del curso, su descripción, y lo que se comparte con quien pide informes. */
export function ResumenCurso({ curso }: { curso: CursoDetalle }) {
  const ocupados = Math.max(0, curso.cupos_maximos - curso.cupos_disponibles);
  const porcentaje = curso.cupos_maximos > 0 ? Math.min(100, Math.round((ocupados / curso.cupos_maximos) * 100)) : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <CifraFicha icono={Banknote} termino="Precio" valor={moneda(curso.precio)} />
        <CifraFicha icono={Users} termino="Cupos libres" valor={`${numero(curso.cupos_disponibles)} de ${numero(curso.cupos_maximos)}`}>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-panel-border" aria-hidden="true">
            <div className="h-full rounded-full bg-academico-600" style={{ width: `${porcentaje}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-panel-muted">{numero(ocupados)} ocupados</p>
        </CifraFicha>
        <CifraFicha icono={Clock} termino="Duración" valor={`${numero(curso.duracion_horas)} horas`} />
        <CifraFicha icono={MonitorSmartphone} termino="Modalidad" valor={etiqueta('modalidad', curso.modalidad)} />
      </div>

      <BloqueFicha id="ficha-datos" titulo="Datos académicos">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-panel-muted">Categoría</dt>
            <dd className="mt-1 text-sm font-medium text-panel-text">{etiqueta('categoria', curso.categoria)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-panel-muted">Horario</dt>
            <dd className="mt-1 break-words text-sm font-medium text-panel-text">{curso.horario || '—'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wide text-panel-muted">Descripción</dt>
            <dd className="mt-1 max-w-3xl whitespace-pre-line break-words text-sm leading-relaxed text-panel-text">{curso.descripcion || '—'}</dd>
          </div>
        </dl>
      </BloqueFicha>

      {!curso.eliminado ? (
        <BloqueFicha id="ficha-compartir" titulo="Compartir" descripcion="Para responder a quien pide informes." acciones={<CompartirCurso curso={curso} />} />
      ) : null}

      <p className="text-xs text-panel-muted">
        Registrado el {fecha(curso.creado_en)} · Última actualización el {fecha(curso.actualizado_en)}
      </p>
    </div>
  );
}
