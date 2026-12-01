import type { EventoHistorialBasico } from '@/features/academico/tipos';
import { ETIQUETAS } from '@/lib/panel/formato';

const FECHA_HORA = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });

type Entidad = 'estudiante' | 'curso';

const ACCIONES: Record<Entidad, Record<string, string>> = { estudiante: ETIQUETAS.accionEstudiante, curso: ETIQUETAS.accionCurso };
const CAMPOS: Record<Entidad, Record<string, string>> = { estudiante: ETIQUETAS.campoEstudiante, curso: ETIQUETAS.campoCurso };
const ESTADOS: Record<Entidad, Record<string, string>> = { estudiante: ETIQUETAS.estadoEstudiante, curso: ETIQUETAS.estadoCurso };

/**
 * Línea de tiempo del historial de un estudiante o un curso. Lo que llega del servidor es auditoría minimizada:
 * acción, fecha, autor, nombres de campo y transición de estado; nunca valores personales ni IP.
 */
export function HistorialAcademico({ entidad, eventos }: { entidad: Entidad; eventos: EventoHistorialBasico[] }) {
  if (eventos.length === 0) return <p className="py-8 text-center text-sm text-panel-muted">Sin operaciones registradas.</p>;

  const estado = (valor: string) => ESTADOS[entidad][valor] ?? valor;

  return (
    <ol className="space-y-3">
      {eventos.map((evento) => {
        const campos = evento.campos.map((campo) => CAMPOS[entidad][campo] ?? campo);
        const cambioDeEstado = evento.estado_anterior && evento.estado_nuevo ? `${estado(evento.estado_anterior)} → ${estado(evento.estado_nuevo)}` : null;
        const camposCambiados = campos.length > 0 && evento.accion.endsWith('_actualizado') ? campos : [];
        return (
          <li key={evento.id} className="rounded-lg border border-panel-border bg-panel-surface p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <p className="flex items-center gap-2.5 text-sm font-semibold text-panel-text">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-academico-600" aria-hidden="true" />
                {ACCIONES[entidad][evento.accion] ?? evento.accion}
              </p>
              <p className="text-xs text-panel-muted">
                <time dateTime={evento.fecha}>{FECHA_HORA.format(new Date(evento.fecha))}</time>
                {evento.usuario ? ` · ${evento.usuario}` : ''}
              </p>
            </div>
            {cambioDeEstado ? <p className="mt-2 pl-5 text-sm text-panel-muted">Estado: {cambioDeEstado}</p> : null}
            {camposCambiados.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-5">
                <span className="text-xs text-panel-muted">Cambios en:</span>
                {camposCambiados.map((campo) => (
                  <span key={campo} className="rounded-full bg-panel-bg px-2.5 py-0.5 text-xs text-panel-text">{campo}</span>
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
