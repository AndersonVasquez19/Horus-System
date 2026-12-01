'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { rutaSinFicha } from '@/lib/panel/ficha-modal';

/**
 * Marco de una ficha en modal sobre su listado. Lo abre la dirección (`ver`, leído por el servidor) y cerrarlo la limpia,
 * así que el botón Atrás también lo cierra y los filtros del listado se conservan. El contenido llega por `children`.
 */
export function ModalFicha({ ver, titulo, listado, children }: { ver: string | null; titulo: string; listado: string; children: ReactNode }) {
  const router = useRouter();
  // Se cierra al instante, sin esperar a que el servidor responda a la dirección nueva.
  const [cerrado, setCerrado] = useState<string | null>(null);
  if (ver === null && cerrado !== null) setCerrado(null);

  return (
    <Dialogo
      abierto={ver !== null && ver !== cerrado}
      lado="centro"
      ancho="2xl"
      titulo={titulo}
      onCerrar={() => {
        setCerrado(ver);
        router.replace(rutaSinFicha(listado, window.location.search), { scroll: false });
      }}
    >
      {children}
    </Dialogo>
  );
}

export function EsqueletoFichaModal({ etiqueta }: { etiqueta: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={etiqueta}>
      <div className="h-14 animate-pulse rounded-lg bg-panel-bg" />
      <div className="h-10 animate-pulse rounded-lg bg-panel-bg" />
      <div className="h-64 animate-pulse rounded-lg bg-panel-bg" />
    </div>
  );
}
