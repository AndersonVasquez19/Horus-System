'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { useAvisos } from '@/components/shared/ui/avisos';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import type { ResultadoBff } from '@/lib/panel/cliente';
import type { ErrorPanel } from '@/lib/panel/tipos';

interface OpcionesMutacion<T> {
  /** Ruta de la API del panel (sin `/api/bff/panel/`). */
  destino: string;
  metodo?: 'POST' | 'PUT' | 'DELETE';
  cuerpo?: unknown;
  /** Aviso de éxito; sin él no se muestra ninguno. */
  exito?: string | ((datos: T) => string);
  /**
   * Errores de validación (422) en línea: no se muestra aviso y el llamador pinta `error.errors` en el formulario.
   * Los demás errores siempre van a un aviso persistente.
   */
  erroresEnLinea?: boolean;
  /** Vuelve a pedir los datos de la página (por defecto sí). */
  refrescar?: boolean;
}

/**
 * Política única de las operaciones con efecto del panel: llamada al BFF (CSRF, reintento 419 y sesión vencida ya
 * resueltos en `useOperacionPanel`), aviso de éxito, aviso de error persistente y refresco de la página. Reemplaza
 * el `try`/aviso/`router.refresh()` que cada acción repetía a mano.
 */
export function useMutacion() {
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [refrescando, iniciar] = useTransition();
  const [error, setError] = useState<ErrorPanel | null>(null);

  const mutar = useCallback(
    async <T = unknown>({ destino, metodo = 'POST', cuerpo, exito, erroresEnLinea = false, refrescar = true }: OpcionesMutacion<T>): Promise<ResultadoBff<T>> => {
      setEnviando(true);
      setError(null);
      try {
        const resultado = await ejecutar<T>(destino, metodo, cuerpo);
        if (resultado.ok) {
          if (exito) mostrar('exito', typeof exito === 'function' ? exito(resultado.datos) : exito);
          if (refrescar) iniciar(() => router.refresh());
        } else {
          setError(resultado.error);
          const enLinea = erroresEnLinea && resultado.estado === 422;
          // La sesión vencida ya redirige al acceso: no se avisa encima.
          if (!enLinea && resultado.estado !== 401) mostrar('error', resultado.error.message);
        }
        return resultado;
      } finally {
        setEnviando(false);
      }
    },
    [ejecutar, mostrar, router],
  );

  return { mutar, pendiente: enviando || refrescando, error, limpiarError: () => setError(null) };
}
