'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { rutaSinFichaCurso } from '@/lib/panel/ficha-curso';

/**
 * Marco del modal de la ficha. Lo abre la dirección (`ver`, leído por el servidor) y cerrarlo la limpia, así que el botón
 * Atrás también lo cierra y los filtros del listado se conservan. El contenido llega por `children`.
 */
export function ModalFichaCurso({ ver, children }: { ver: string | null; children: ReactNode }) {
  const router = useRouter();
  // Se cierra al instante, sin esperar a que el servidor responda a la dirección nueva.
  const [cerrado, setCerrado] = useState<string | null>(null);
  if (ver === null && cerrado !== null) setCerrado(null);

  return (
    <Dialogo
      abierto={ver !== null && ver !== cerrado}
      lado="centro"
      ancho="2xl"
      titulo="Ficha del curso"
      onCerrar={() => {
        setCerrado(ver);
        router.replace(rutaSinFichaCurso(window.location.search), { scroll: false });
      }}
    >
      {children}
    </Dialogo>
  );
}
