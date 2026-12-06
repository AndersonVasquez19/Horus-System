import type { MetaExpediente } from '@/features/notificaciones/tipos';

export type OperacionGestion = MetaExpediente['operaciones'][number];
export type ModoGestion = 'gestion' | 'resolucion';

/** Orden de las pestañas; el gestión interna (lateral) y la resolución formal (área principal) se reparten las operaciones. */
const ORDEN: readonly OperacionGestion[] = ['responsable', 'tipo', 'nota', 'respuesta'];
const DE_GESTION: ReadonlySet<OperacionGestion> = new Set(['responsable', 'tipo', 'nota']);

/** Operaciones de `modo` que Laravel admite para este caso y usuario (las vuelve a comprobar al ejecutar). */
export const operacionesDe = (meta: Pick<MetaExpediente, 'operaciones'>, modo: ModoGestion): OperacionGestion[] =>
  ORDEN.filter((op) => meta.operaciones.includes(op) && DE_GESTION.has(op) === (modo === 'gestion'));
