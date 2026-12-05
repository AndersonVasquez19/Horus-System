import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import { ExpedienteReclamacionVista } from '@/features/reclamaciones/expediente';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { rutas } from '@/lib/panel/rutas';
import { esUuid } from '@/lib/panel/validacion';

export const metadata = { title: 'Reclamación' };

export const instant = false;

const volver = (
  <Button variant="outline" asChild>
    <Link href={rutas.reclamaciones.listado()}>Volver al libro de reclamaciones</Link>
  </Button>
);

export default function ReclamacionPage({ params }: { params: Promise<{ id: string }> }) {
  if (!RECLAMACIONES_EN_PANEL) redirect(rutas.reclamaciones.listado());
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-card" aria-label="Cargando la reclamación" />}>
      <Expediente params={params} />
    </Suspense>
  );
}

async function Expediente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;

  const resultado = await consultarPanel<{ data: ExpedienteReclamacion; meta: MetaExpediente }>(`compartido/reclamaciones/${id}`, rutas.reclamaciones.detalle(id));
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." accion={volver} />;

  return <ExpedienteReclamacionVista r={resultado.datos.data} meta={resultado.datos.meta} />;
}
