import 'server-only';

import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { COOKIE_NAVEGADOR, llamarLaravel } from '@/lib/panel/laravel';
import { ipDelCliente } from '@/lib/panel/red';
import type { Notificacion } from '@/features/notificaciones/tipos';
import type { InsigniasNavegacion } from '@/lib/panel/navegacion';
import { Campana, CampanaSinConteo } from '@/components/panel/shell/campana';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';

interface ConteosCampana {
  notificaciones_sin_leer?: number;
  aprobaciones_pendientes?: number;
  reclamaciones_por_vencer?: number;
  mensajes_nuevos?: number;
}

interface ResumenCampana {
  recientes: Notificacion[];
  pendientes: number | null;
  insignias: InsigniasNavegacion;
}

const VACIO: ResumenCampana = { recientes: [], pendientes: null, insignias: {} };

const leerRecientes = cache(async (cookieSesion: string, ipCliente: string | null): Promise<ResumenCampana> => {
  const respuesta = await llamarLaravel<{ data?: Notificacion[]; meta?: { pendientes?: unknown; conteos?: ConteosCampana } }>(
    'compartido/notificaciones/recientes',
    { cookieSesion, ipCliente },
  );
  if (!respuesta.ok) return VACIO;

  const total = respuesta.datos.meta?.pendientes;
  const conteos = respuesta.datos.meta?.conteos ?? {};
  const pendientes = typeof total === 'number' && Number.isInteger(total) && total >= 0 ? total : null;

  const insignias: InsigniasNavegacion = {};
  if (typeof conteos.aprobaciones_pendientes === 'number' && conteos.aprobaciones_pendientes > 0) {
    insignias.aprobaciones = conteos.aprobaciones_pendientes;
  }
  const urgenciasReclamaciones = (RECLAMACIONES_EN_PANEL ? (conteos.reclamaciones_por_vencer ?? 0) : 0) + (conteos.mensajes_nuevos ?? 0);
  if (urgenciasReclamaciones > 0) {
    insignias.reclamaciones = urgenciasReclamaciones;
  }

  return {
    recientes: Array.isArray(respuesta.datos.data) ? respuesta.datos.data : [],
    pendientes,
    insignias,
  };
});

/** Consulta en caché por petición: alimenta tanto la campana como las insignias de la barra lateral sin duplicar llamadas. */
export async function obtenerInsigniasNavegacion(): Promise<InsigniasNavegacion> {
  const cookieSesion = (await cookies()).get(COOKIE_NAVEGADOR)?.value;
  if (!cookieSesion) return {};
  return (await leerRecientes(cookieSesion, ipDelCliente(await headers()))).insignias;
}

/**
 * Campana del panel: desplegable con las últimas no leídas y enlace a la bandeja completa.
 * Si Laravel no responde, queda como enlace simple sin conteo para no afectar al resto del panel.
 */
export async function CampanaNotificaciones() {
  const cookieSesion = (await cookies()).get(COOKIE_NAVEGADOR)?.value;
  if (!cookieSesion) return <CampanaSinConteo />;

  const resumen = await leerRecientes(cookieSesion, ipDelCliente(await headers()));
  return <Campana iniciales={resumen.recientes} pendientesIniciales={resumen.pendientes} />;
}
