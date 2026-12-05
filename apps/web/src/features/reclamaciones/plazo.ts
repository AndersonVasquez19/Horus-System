import type { Tono } from '@/lib/panel/estados';
import { RECLAMACION_DIAS_POR_VENCER } from '@/lib/panel/reglas';

/** Días de calendario entre dos fechas AAAA-MM-DD (negativo si `hasta` es anterior). */
export function diasCalendario(desde: string, hasta: string): number {
  const [a1, m1, d1] = desde.split('-').map(Number);
  const [a2, m2, d2] = hasta.split('-').map(Number);
  if (!a1 || !m1 || !d1 || !a2 || !m2 || !d2) return 0;
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Semáforo del plazo legal de un caso abierto; null si ya no corre (respondido o concluido). */
export function semaforoPlazo(caso: { estado: string; fecha_limite: string; plazo_suspendido: boolean }, hoy: string): { texto: string; tono: Tono } | null {
  if (caso.estado !== 'abierto') return null;
  if (caso.plazo_suspendido) return { texto: 'Plazo suspendido', tono: 'aviso' };
  const dias = diasCalendario(hoy, caso.fecha_limite);
  if (dias < 0) return { texto: `Vencida hace ${Math.abs(dias)} d`, tono: 'peligro' };
  if (dias === 0) return { texto: 'Vence hoy', tono: 'peligro' };
  if (dias <= RECLAMACION_DIAS_POR_VENCER) return { texto: `Vence en ${dias} d`, tono: 'aviso' };
  return { texto: `${dias} d restantes`, tono: 'exito' };
}
