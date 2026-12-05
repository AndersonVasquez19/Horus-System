'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

/**
 * Caché de datos del lado del navegador para el panel: selectores remotos y búsqueda de la paleta ⌘K. Lo que se pinta
 * en el servidor no pasa por aquí. Un cliente por pestaña; los datos se consideran frescos 30 s y no se reintenta un
 * 4xx (permiso o validación no se arreglan repitiendo).
 */
export function ProveedorConsultas({ children }: { children: ReactNode }) {
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (intentos, error) => intentos < 2 && !(error instanceof ErrorConsulta && error.estado >= 400 && error.estado < 500),
          },
        },
      }),
  );
  return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}

/** Error de una consulta del panel, con el estado HTTP para decidir si reintentar. */
export class ErrorConsulta extends Error {
  constructor(
    mensaje: string,
    readonly estado: number,
  ) {
    super(mensaje);
    this.name = 'ErrorConsulta';
  }
}
