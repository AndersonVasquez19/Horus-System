'use client';

import { RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';

/** Vuelve a pedir los datos de la página (`router.refresh()`) sin recargar el navegador ni perder los filtros. */
export function BotonReintentar({ etiqueta = 'Reintentar' }: { etiqueta?: string }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  return (
    <Button variant="outline" disabled={pendiente} onClick={() => iniciar(() => router.refresh())}>
      <RotateCw className={pendiente ? 'animate-spin' : undefined} aria-hidden="true" />
      {etiqueta}
    </Button>
  );
}
