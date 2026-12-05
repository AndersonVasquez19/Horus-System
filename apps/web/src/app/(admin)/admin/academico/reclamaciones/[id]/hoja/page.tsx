import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { HojaReclamacionDatos } from '@/features/notificaciones/tipos';
import { HojaReclamacion } from '@/features/reclamaciones/hoja';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { esUuid } from '@/lib/panel/validacion';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Hoja de reclamación' };

export const instant = false;

const volver = (
  <Button variant="outline" asChild>
    <Link href={rutas.reclamaciones.listado()}>Volver al libro de reclamaciones</Link>
  </Button>
);

export default function HojaReclamacionPage({ params }: { params: Promise<{ id: string }> }) {
  if (!RECLAMACIONES_EN_PANEL) redirect(rutas.reclamaciones.listado());
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[36rem] max-w-3xl rounded-card" aria-label="Preparando la hoja" />}>
      <Hoja params={params} />
    </Suspense>
  );
}

async function Hoja({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;

  const resultado = await consultarPanel<{ data: HojaReclamacionDatos }>(`compartido/reclamaciones/${id}/hoja`, rutas.reclamaciones.hoja(id));
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." accion={volver} />;

  const hoja = resultado.datos.data;
  return (
    <>
      <div className="no-imprimir">
        <CabeceraPagina
          titulo={`Hoja de reclamación ${hoja.numero}`}
          descripcion="Vista de impresión en A4."
          migas={[{ etiqueta: 'Reclamaciones', href: rutas.reclamaciones.listado() }, { etiqueta: hoja.numero, href: rutas.reclamaciones.detalle(hoja.id) }, { etiqueta: 'Hoja' }]}
        />
      </div>
      <HojaReclamacion hoja={hoja} />
    </>
  );
}
