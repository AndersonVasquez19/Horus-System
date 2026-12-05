import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido } from '@/components/panel/estados-vista';
import { Skeleton } from '@/components/ui/skeleton';
import type { PerfilPropio, SesionActiva } from '@/features/notificaciones/tipos';
import { CuentaPerfil } from '@/features/perfil/cuenta';
import { SesionesPerfil } from '@/features/perfil/sesiones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { fechaHora } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Mi perfil' };

export default function PerfilPage() {
  return (
    <>
      <CabeceraPagina titulo="Mi perfil" descripcion="Tus datos de acceso y dispositivos con sesión abierta." />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando tu perfil" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const [perfil, sesiones] = await Promise.all([
    consultarPanel<{ data: PerfilPropio }>('compartido/perfil', rutas.perfil),
    consultarPanel<{ data: { disponible: boolean; sesiones: SesionActiva[] } }>('compartido/perfil/sesiones', rutas.perfil),
  ]);
  if (perfil.estado === 'prohibido' || sesiones.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (perfil.estado !== 'ok' || sesiones.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const p = perfil.datos.data;
  const { disponible, sesiones: lista } = sesiones.datos.data;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <CuentaPerfil perfil={p} />
      <SesionesPerfil disponible={disponible} sesiones={lista.map((s) => ({ ...s, ultima_local: fechaHora(s.ultima_actividad) }))} />
    </div>
  );
}
