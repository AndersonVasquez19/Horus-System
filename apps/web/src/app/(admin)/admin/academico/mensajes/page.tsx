import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { Skeleton } from '@/components/ui/skeleton';
import { MensajesContacto } from '@/features/reclamaciones/mensajes';
import type { ParametrosUrl } from '@/lib/panel/listado';

export const metadata = { title: 'Mensajes de contacto' };

/** Bandeja de «Contáctanos» de la web, aparte del Libro de reclamaciones (misma API y permiso `reclamaciones.ver`). */
export default async function MensajesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  return (
    <>
      <CabeceraPagina titulo="Mensajes de contacto" descripcion="Consultas enviadas desde el formulario «Contáctanos» de la web." />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando los mensajes" />}>
        <MensajesContacto parametros={parametros} />
      </Suspense>
    </>
  );
}
