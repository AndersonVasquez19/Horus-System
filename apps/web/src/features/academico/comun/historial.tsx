import { LineaTiempo, type EventoLinea } from '@/components/panel/linea-tiempo';
import type { EventoHistorialBasico } from '@/features/academico/tipos';
import type { Tono } from '@/lib/panel/estados';
import { estado } from '@/lib/panel/estados';
import { ETIQUETAS, fechaHora } from '@/lib/panel/formato';

type Entidad = 'estudiante' | 'curso';

const ACCIONES: Record<Entidad, Record<string, string>> = { estudiante: ETIQUETAS.accionEstudiante, curso: ETIQUETAS.accionCurso };
const CAMPOS: Record<Entidad, Record<string, string>> = { estudiante: ETIQUETAS.campoEstudiante, curso: ETIQUETAS.campoCurso };

/** El tono del punto dice el tipo de operación: alta y restauración en verde, retiro en rojo, el resto neutro. */
function tonoDe(accion: string): Tono {
  if (/_(creado|restaurado|publicado)$/.test(accion)) return 'exito';
  if (/_(eliminado|archivado|despublicado)$/.test(accion)) return 'peligro';
  return 'neutro';
}

/**
 * Historial de un estudiante o un curso. Lo que llega del servidor es auditoría minimizada: acción, fecha, autor, nombres
 * de campo y transición de estado; nunca valores personales ni IP.
 */
export function HistorialEntidad({ entidad, eventos }: { entidad: Entidad; eventos: readonly EventoHistorialBasico[] }) {
  if (eventos.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Sin operaciones registradas.</p>;

  const nombreEstado = (valor: string) => estado(entidad, valor).texto;
  const lineas: EventoLinea[] = eventos.map((evento) => {
    const campos = evento.accion.endsWith('_actualizado') ? evento.campos.map((campo) => CAMPOS[entidad][campo] ?? campo) : [];
    const cambioDeEstado = evento.estado_anterior && evento.estado_nuevo ? `Estado: ${nombreEstado(evento.estado_anterior)} → ${nombreEstado(evento.estado_nuevo)}` : null;
    const detalle = [cambioDeEstado, campos.length > 0 ? `Cambios en: ${campos.join(', ')}` : null].filter(Boolean).join(' · ');
    return {
      id: evento.id,
      titulo: ACCIONES[entidad][evento.accion] ?? evento.accion,
      cuando: fechaHora(evento.fecha),
      fechaIso: evento.fecha,
      detalle: detalle || undefined,
      autor: evento.usuario ?? undefined,
      tono: tonoDe(evento.accion),
    };
  });

  return <LineaTiempo eventos={lineas} etiqueta={`Historial del ${entidad}`} />;
}
