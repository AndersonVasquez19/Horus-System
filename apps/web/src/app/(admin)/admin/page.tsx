import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { Suspense } from 'react';
import { BotonCerrarSesion } from '@/components/shared/boton-cerrar-sesion';
import { Skeleton } from '@/components/ui/skeleton';
import { obtenerSesion } from '@/lib/panel/sesion';
import { rutas } from '@/lib/panel/rutas';

// Título neutro: esta página solo resuelve la sesión y redirige; no debe mostrarse como una pantalla propia.
export const metadata = { title: 'Horus Group' };

/** Entrada común: quien tiene acceso al panel académico va directo; el resto ve un aviso. */
export default function AdminInicioPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-3xl rounded-panel" aria-busy="true" aria-label="Cargando el panel" />}>
        <SelectorPanel />
      </Suspense>
    </div>
  );
}

async function SelectorPanel() {
  const resultado = await obtenerSesion();
  if (resultado.estado === 'anonimo') redirect('/login');
  if (resultado.estado === 'no_disponible') {
    return (
      <p role="alert" className="rounded-card border border-border bg-card p-6 text-sm text-foreground shadow-card">
        El panel no está disponible en este momento. Inténtalo de nuevo en unos minutos.
      </p>
    );
  }

  const { sesion } = resultado;
  if (sesion.paneles.academico) redirect(rutas.inicio);

  return (
    <div className="w-full max-w-3xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Horus Group SRL</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Hola, {sesion.usuario.nombre}</h1>
        </div>
        <BotonCerrarSesion className="text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-ring" />
      </div>
      <div role="alert" className="flex gap-3 rounded-card border border-border bg-card p-6 shadow-card text-sm text-foreground">
        <ShieldAlert className="h-5 w-5 shrink-0 text-warning-fg" aria-hidden="true" />
        Tu cuenta no tiene acceso al panel. Contacta con un administrador.
      </div>
    </div>
  );
}
