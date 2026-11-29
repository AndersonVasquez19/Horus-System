import 'server-only';
import { createHmac } from 'node:crypto';
import { configuracionApi, urlPublicaImagen } from '@/lib/horus-api';
import { rutaNext, rutaPermitida } from '@/lib/chat-rutas';
import { sanearSugerencias, type ClaveSugerencia } from '@/lib/chat-sugerencias';

/**
 * Cliente servidor a servidor del chat (`POST /api/public/v1/chat` de Laravel, que a su vez consulta Horus AI).
 * Next nunca habla directamente con Python: Laravel mantiene la barrera de privacidad, la contingencia institucional
 * y el registro de metadatos. La IA solo orienta; aquí no hay ninguna operación sobre datos empresariales.
 */

export const MAX_MENSAJE = 2000;
export const MAX_CUERPO_BYTES = 8 * 1024;
const TIMEOUT_MS = 8000;

export interface TarjetaChat {
  id: string;
  tipo: 'curso' | 'servicio';
  titulo: string;
  descripcion: string;
  url: string;
  imagen: string | null;
  accion: string;
  motivo?: string;
}

export interface RedMiembroChat {
  tipo: 'facebook' | 'whatsapp';
  etiqueta: string;
  url: string;
}

export interface TarjetaMiembroChat {
  id: string;
  nombre: string;
  cargo: string;
  descripcion: string;
  foto: string;
  redes: RedMiembroChat[];
}

export interface RespuestaChat {
  respuesta: string;
  fuente: string;
  tarjetas?: TarjetaChat[];
  /** Tarjetas públicas del equipo de Horus Group SRL (Quiénes somos), validadas en Laravel y aquí. */
  tarjetas_miembros?: TarjetaMiembroChat[];
  /** Rutas de secciones del sitio (lista blanca), ya validadas en Laravel y aquí. */
  enlaces?: string[];
  /** Siguientes pasos (claves cerradas) que propone el asistente; el widget los traduce a botones. */
  sugerencias?: ClaveSugerencia[];
  /** Referencia firmada por Laravel para votar esta respuesta. */
  respuesta_id?: string;
}

export const REFERENCIA_RESPUESTA = /^[1-9][0-9]{0,17}\.[a-f0-9]{64}$/;
const ID_MIEMBRO = /^[a-z0-9_-]{1,32}$/;
const FOTO_MIEMBRO = /^\/images\/somos\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/;
const URL_FACEBOOK_MIEMBRO = /^https:\/\/(?:www|web)\.facebook\.com\/[A-Za-z0-9./_%?=&-]+$/;
const URL_WHATSAPP_OFICIAL = 'https://wa.me/51972021374';

export async function enviarMetricaChat(tipo: 'voto' | 'contacto', datos: Record<string, string>, visitante: string): Promise<boolean> {
  const cfg = configuracionApi();
  if (cfg === null) return false;
  try {
    const respuesta = await fetch(`${cfg.base}/api/public/v1/chat/${tipo}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Horus-Web-Token': cfg.token,
        'X-Horus-Visitante': visitante,
      },
      body: JSON.stringify(datos),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return respuesta.ok;
  } catch {
    return false;
  }
}

export type ResultadoChat =
  | { ok: true; data: RespuestaChat }
  | { ok: false; estado: 429 | 503; reintentarEn?: number };

/** Identificador opaco del visitante: HMAC de su IP con el token de servicio. La IP en claro nunca sale de Next. */
export function identificadorVisitante(ip: string): string | null {
  const cfg = configuracionApi();
  return cfg === null ? null : createHmac('sha256', cfg.token).update(`visitante|${ip}`).digest('hex');
}

function texto(valor: unknown, max: number): string | null {
  return typeof valor === 'string' && valor.trim() !== '' && valor.length <= max ? valor : null;
}

/** Valida y reduce la respuesta de Laravel: solo texto acotado, rutas de la lista blanca e imágenes de Laravel. */
export function sanearRespuesta(bruto: unknown): RespuestaChat | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const respuesta = texto(r.respuesta, 6000);
  const fuente = texto(r.fuente, 20);
  if (respuesta === null || fuente === null) return null;

  const salida: RespuestaChat = { respuesta, fuente };
  if (Array.isArray(r.tarjetas)) {
    const tarjetas: TarjetaChat[] = [];
    for (const t of r.tarjetas.slice(0, 5)) {
      if (typeof t !== 'object' || t === null) continue;
      const c = t as Record<string, unknown>;
      const id = texto(c.id, 64);
      const titulo = texto(c.titulo, 120);
      const descripcion = texto(c.descripcion, 500);
      const accion = texto(c.accion, 60);
      const url = rutaNext(c.url);
      if (id === null || titulo === null || descripcion === null || accion === null || url === null) continue;
      if (c.tipo !== 'curso' && c.tipo !== 'servicio') continue;
      const motivo = texto(c.motivo, 180);
      const tarjeta: TarjetaChat = {
        id,
        tipo: c.tipo,
        titulo,
        descripcion,
        url,
        imagen: urlPublicaImagen(typeof c.imagen === 'string' ? c.imagen : null),
        accion,
      };
      if (motivo !== null) tarjeta.motivo = motivo;
      tarjetas.push(tarjeta);
    }
    if (tarjetas.length > 0) salida.tarjetas = tarjetas;
  }
  if (Array.isArray(r.tarjetas_miembros)) {
    const tarjetasMiembros: TarjetaMiembroChat[] = [];
    const vistos = new Set<string>();
    for (const m of r.tarjetas_miembros.slice(0, 10)) {
      if (typeof m !== 'object' || m === null) continue;
      const c = m as Record<string, unknown>;
      const id = texto(c.id, 32);
      const nombre = texto(c.nombre, 80);
      const cargo = texto(c.cargo, 80);
      const descripcion = texto(c.descripcion, 320);
      const foto = texto(c.foto, 160);
      if (
        id === null ||
        !ID_MIEMBRO.test(id) ||
        vistos.has(id) ||
        nombre === null ||
        cargo === null ||
        descripcion === null ||
        foto === null ||
        foto.includes('..') ||
        !FOTO_MIEMBRO.test(foto) ||
        !Array.isArray(c.redes)
      ) {
        continue;
      }
      const redes: RedMiembroChat[] = [];
      for (const red of c.redes.slice(0, 4)) {
        if (typeof red !== 'object' || red === null) continue;
        const item = red as Record<string, unknown>;
        const etiqueta = texto(item.etiqueta, 32);
        const url = texto(item.url, 300);
        if (etiqueta === null || url === null) continue;
        if (item.tipo === 'facebook' && URL_FACEBOOK_MIEMBRO.test(url)) {
          redes.push({ tipo: 'facebook', etiqueta, url });
        } else if (item.tipo === 'whatsapp' && url === URL_WHATSAPP_OFICIAL) {
          redes.push({ tipo: 'whatsapp', etiqueta, url });
        }
      }
      if (redes.length === 0) continue;
      vistos.add(id);
      tarjetasMiembros.push({ id, nombre, cargo, descripcion, foto, redes });
    }
    if (tarjetasMiembros.length > 0) salida.tarjetas_miembros = tarjetasMiembros;
  }
  if (Array.isArray(r.enlaces)) {
    const enlaces = r.enlaces
      .slice(0, 3)
      .map((ruta) => rutaPermitida(ruta))
      .filter((ruta): ruta is string => ruta !== null);
    if (enlaces.length > 0) salida.enlaces = [...new Set(enlaces)];
  }
  const sugerencias = sanearSugerencias(r.sugerencias);
  if (sugerencias.length > 0) salida.sugerencias = sugerencias;
  if (typeof r.respuesta_id === 'string' && REFERENCIA_RESPUESTA.test(r.respuesta_id)) salida.respuesta_id = r.respuesta_id;
  return salida;
}

export async function enviarMensajeChat(mensaje: string, sessionId: string, visitante: string): Promise<ResultadoChat> {
  const cfg = configuracionApi();
  if (cfg === null) return { ok: false, estado: 503 };
  try {
    const respuesta = await fetch(`${cfg.base}/api/public/v1/chat`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Horus-Web-Token': cfg.token,
        'X-Horus-Visitante': visitante,
      },
      body: JSON.stringify({ mensaje, session_id: sessionId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (respuesta.status === 429) {
      const espera = Number(respuesta.headers.get('retry-after'));
      return { ok: false, estado: 429, reintentarEn: Number.isFinite(espera) && espera > 0 ? Math.min(espera, 120) : undefined };
    }
    if (!respuesta.ok) return { ok: false, estado: 503 };
    const data = sanearRespuesta(await respuesta.json());
    return data === null ? { ok: false, estado: 503 } : { ok: true, data };
  } catch {
    return { ok: false, estado: 503 };
  }
}
