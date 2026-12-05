import type { MetaExpediente } from '@/features/notificaciones/tipos';

export type OperacionGestion = MetaExpediente['operaciones'][number];
export type ModoGestion = 'triage' | 'resolucion';

/** Orden de las pestañas; el triage interno (lateral) y la resolución formal (área principal) se reparten las operaciones. */
const ORDEN: readonly OperacionGestion[] = ['responsable', 'tipo', 'nota', 'respuesta', 'propuesta', 'rechazo', 'aceptacion'];
const DEL_TRIAGE: ReadonlySet<OperacionGestion> = new Set(['responsable', 'tipo', 'nota']);

/** Operaciones de `modo` que Laravel admite para este caso y usuario (las vuelve a comprobar al ejecutar). */
export const operacionesDe = (meta: Pick<MetaExpediente, 'operaciones'>, modo: ModoGestion): OperacionGestion[] =>
  ORDEN.filter((op) => meta.operaciones.includes(op) && DEL_TRIAGE.has(op) === (modo === 'triage'));
