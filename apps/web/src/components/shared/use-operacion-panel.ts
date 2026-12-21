'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { llamarBff, type ResultadoBff } from '@/lib/panel/cliente';
import { urlLogin } from '@/lib/panel/redireccion';
import type { ErrorPanel, SesionPanel } from '@/lib/panel/tipos';
import { useSesionPanel } from './sesion-panel-contexto';

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Resultado de último recurso: los llamadores nunca deben recibir una excepción (dejaría formularios bloqueados). */
const ERROR_INESPERADO: ErrorPanel = { message: 'No se pudo completar la operación. Inténtalo de nuevo.', code: 'error_inesperado' };

/** 404 de Laravel sobre un registro abierto: casi siempre otra persona lo eliminó mientras se trabajaba. */
const MENSAJE_404_GENERICO = 'El recurso solicitado no existe.';
const REGISTRO_INEXISTENTE = 'Este registro ya no existe o fue eliminado por otra persona. Actualizamos la página.';

/**
 * Operaciones del panel desde componentes cliente, siempre a través del BFF (`/api/bff/panel/*`).
 *
 * - Envía el token CSRF de la sesión ya validada por Laravel.
 * - Si Laravel responde 419 (token rotado, p. ej. tras iniciar sesión en otra pestaña), relee la sesión una vez y
 *   reintenta. Es seguro: un 419 significa que Laravel rechazó la petición antes de ejecutar nada.
 * - Si la sesión terminó (401), vuelve al acceso conservando la página actual.
 */
export function useOperacionPanel() {
  const sesion = useSesionPanel();
  const router = useRouter();
  const ruta = usePathname();
  const csrf = useRef(sesion.csrf_token);
  useEffect(() => {
    csrf.current = sesion.csrf_token;
  }, [sesion.csrf_token]);

  /**
   * Hace el intento y, si Laravel rechaza el token CSRF (419), relee la sesión una vez y repite. Es seguro: un 419
   * significa que Laravel rechazó la petición antes de ejecutar nada.
   */
  const conRenovacion = useCallback(async <R,>(intentar: () => Promise<R>, esRechazoCsrf: (r: R) => boolean): Promise<R> => {
    const primero = await intentar();
    if (!esRechazoCsrf(primero)) return primero;
    const renovada = await llamarBff<{ data: SesionPanel }>('/api/bff/auth/sesion');
    if (!renovada.ok) return primero;
    csrf.current = renovada.datos.data.csrf_token;
    return intentar();
  }, []);

  const ejecutar = useCallback(
    async <T,>(destino: string, metodo: Metodo = 'GET', cuerpo?: unknown): Promise<ResultadoBff<T>> => {
      const url = `/api/bff/panel/${destino}` as const;
      const intentar = () => llamarBff<T>(url, { metodo, cuerpo: metodo === 'GET' ? undefined : (cuerpo ?? {}), csrf: metodo === 'GET' ? undefined : csrf.current });

      try {
        const resultado = await conRenovacion(intentar, (r) => !r.ok && r.estado === 419);
        if (!resultado.ok && resultado.estado === 401) router.replace(urlLogin(ruta));
        if (!resultado.ok && resultado.estado === 404 && resultado.error.message === MENSAJE_404_GENERICO) {
          // El registro abierto en pantalla ya no existe (lo eliminó otra persona): se avisa claro y se refresca la vista.
          router.refresh();
          return { ...resultado, error: { ...resultado.error, message: REGISTRO_INEXISTENTE } };
        }
        return resultado;
      } catch {
        return { ok: false, estado: 0, error: ERROR_INESPERADO };
      }
    },
    [router, ruta, conRenovacion],
  );

  /** Envía un formulario multipart (imagen de la ficha) con las mismas garantías CSRF y de sesión. */
  const subir = useCallback(
    async <T,>(destino: string, formulario: FormData): Promise<ResultadoBff<T>> => {
      const url = `/api/bff/panel/${destino}` as const;
      const intentar = () => llamarBff<T>(url, { metodo: 'POST', formulario, csrf: csrf.current });

      try {
        const resultado = await conRenovacion(intentar, (r) => !r.ok && r.estado === 419);
        if (!resultado.ok && resultado.estado === 401) router.replace(urlLogin(ruta));
        return resultado;
      } catch {
        return { ok: false, estado: 0, error: ERROR_INESPERADO };
      }
    },
    [router, ruta, conRenovacion],
  );

  /** Descarga un archivo generado por Laravel (`POST` por defecto, o `GET` para documentos sin efecto en datos). */
  const descargar = useCallback(
    async (destino: string, metodo: 'GET' | 'POST' = 'POST'): Promise<{ ok: true; aviso?: string } | { ok: false; error: ErrorPanel }> => {
      const intentar = () =>
        fetch(`/api/bff/panel/${destino}`, {
          method: metodo,
          headers: metodo === 'POST'
            ? { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/pdf, application/zip, application/octet-stream, application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf.current }
            : { Accept: 'application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/zip, application/octet-stream, application/json' },
          body: metodo === 'POST' ? '{}' : undefined,
          credentials: 'same-origin',
          cache: 'no-store',
        });

      let respuesta: Response;
      try {
        respuesta = await conRenovacion(intentar, (r) => r.status === 419);
      } catch {
        return { ok: false, error: { message: 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.', code: 'sin_conexion' } };
      }

      if (!respuesta.ok) {
        if (respuesta.status === 401) router.replace(urlLogin(ruta));
        const error = (await respuesta.json().catch(() => null)) as ErrorPanel | null;
        return { ok: false, error: error && typeof error.message === 'string' ? error : { message: 'No se pudo generar el archivo.', code: 'error' } };
      }

      const tipo = (respuesta.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      const extensionPorDefecto = tipo === 'application/pdf' ? 'pdf' : tipo === 'application/zip' ? 'zip' : tipo === 'application/octet-stream' ? 'dump' : tipo === 'application/json' ? 'json' : 'xlsx';
      const nombre = /filename="?([^";]+)"?/.exec(respuesta.headers.get('content-disposition') ?? '')?.[1] ?? `exportacion.${extensionPorDefecto}`;
      try {
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(await respuesta.blob());
        enlace.download = nombre;
        document.body.append(enlace);
        enlace.click();
        enlace.remove();
        window.setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
      } catch {
        // Corte de red a mitad de la descarga: se informa en vez de dejar el botón en estado de carga.
        return { ok: false, error: { message: 'La descarga se interrumpió. Inténtalo de nuevo.', code: 'sin_conexion' } };
      }
      const aviso = respuesta.headers.get('x-export-truncated') === 'true'
        ? (respuesta.headers.get('x-export-message') ?? undefined)
        : undefined;
      return { ok: true, aviso };
    },
    [router, ruta, conRenovacion],
  );

  return { ejecutar, descargar, subir };
}
