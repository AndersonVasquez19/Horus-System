import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { ShieldAlert, WifiOff } from 'lucide-react';
import { Suspense, type ReactNode } from 'react';
import { filtrarNavegacion, type InsigniasNavegacion, type ModeloNavegacion } from '@/lib/panel/navegacion';
import { urlLogin } from '@/lib/panel/redireccion';
import { rutas } from '@/lib/panel/rutas';
import { obtenerSesion } from '@/lib/panel/sesion';
import { BotonCerrarSesion } from '@/components/shared/boton-cerrar-sesion';
import { CambioClaveObligatorio } from '@/components/shared/cambio-clave-obligatorio';
import { CampanaNotificaciones, obtenerInsigniasNavegacion } from '@/components/shared/campana-notificaciones';
import { RenovadorSesion } from '@/components/shared/renovador-sesion';
import { ProveedorSesionPanel } from '@/components/shared/sesion-panel-contexto';
import { ProveedorAvisos } from '@/components/shared/ui/avisos';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraLateral, COOKIE_BARRA_PLEGADA } from './barra-lateral';
import { CampanaSinConteo } from './campana';
import { MarcaShell } from './marca-shell';
import { MenuCuenta } from './menu-cuenta';
import { MenuMovil } from './menu-movil';
import { MigasSeccion } from './migas-seccion';
import { PaletaComandos } from './paleta-comandos';

interface ShellPanelProps {
  titulo: string;
  navegacion: ModeloNavegacion;
  children: ReactNode;
}

const CLASE_MAIN = 'min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8';

/**
 * Estructura del panel: barra lateral (escritorio) o menú en panel lateral (móvil), barra superior con la sección
 * actual, el buscador ⌘K, la campana y la cuenta, y el contenido como único `<main id="contenido-panel">`.
 *
 * Seguridad: el contenido solo se pinta después de que Laravel confirme la sesión y el acceso al panel. El menú se
 * filtra por permisos como ayuda visual; cada endpoint lo vuelve a comprobar. La guardia lee cookies, por eso va dentro
 * de un `<Suspense>`.
 */
export function ShellPanel({ titulo, navegacion, children }: ShellPanelProps) {
  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#contenido-panel"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-raised print:hidden"
      >
        Saltar al contenido
      </a>
      <Suspense fallback={<EsqueletoShell titulo={titulo} />}>
        <Guardia titulo={titulo} navegacion={navegacion}>
          {children}
        </Guardia>
      </Suspense>
    </div>
  );
}

async function Guardia({ titulo, navegacion, children }: ShellPanelProps) {
  await connection();
  const resultado = await obtenerSesion();

  if (resultado.estado === 'anonimo') {
    const rutaActual = (await headers()).get('x-horus-ruta');
    redirect(urlLogin(rutaActual ?? rutas.inicio));
  }
  if (resultado.estado === 'no_disponible') {
    return (
      <PantallaAviso
        titulo={titulo}
        icono={<WifiOff aria-hidden="true" />}
        encabezado="El panel no está disponible"
        texto="No se pudo verificar tu sesión porque el servicio no responde. Inténtalo de nuevo en unos minutos."
      />
    );
  }

  const { sesion } = resultado;
  if (!sesion.paneles.academico) {
    return (
      <PantallaAviso
        titulo={titulo}
        icono={<ShieldAlert aria-hidden="true" />}
        encabezado="No tienes acceso a este panel"
        texto="Tu cuenta no tiene permiso para entrar aquí. Si crees que es un error, contacta con un administrador."
        acciones={<BotonCerrarSesion className="text-foreground hover:bg-accent" />}
        enlace={{ href: '/', texto: 'Ir al sitio público' }}
      />
    );
  }

  if (sesion.debe_cambiar_clave) {
    return (
      <ProveedorSesionPanel sesion={sesion}>
        <ProveedorAvisos>
          <div className="flex min-h-dvh flex-col">
            <header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6 print:hidden">
              <MarcaShell subtitulo={titulo} />
              <BotonCerrarSesion className="text-foreground hover:bg-accent" />
            </header>
            <RenovadorSesion />
            <main id="contenido-panel" tabIndex={-1} className={CLASE_MAIN}>
              <CambioClaveObligatorio sesion={sesion} />
            </main>
          </div>
        </ProveedorAvisos>
      </ProveedorSesionPanel>
    );
  }

  const modelo = filtrarNavegacion(navegacion, sesion.permisos);
  const plegada = (await cookies()).get(COOKIE_BARRA_PLEGADA)?.value === '1';

  return (
    <ProveedorSesionPanel sesion={sesion}>
      <ProveedorAvisos>
        <div className="flex min-h-dvh">
          <Suspense fallback={<BarraLateral titulo={titulo} modelo={modelo} plegadaInicial={plegada} />}>
            <ConInsignias>{(insignias) => <BarraLateral titulo={titulo} modelo={modelo} insignias={insignias} plegadaInicial={plegada} />}</ConInsignias>
          </Suspense>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-4 sm:px-6 lg:px-8 print:hidden">
              <Suspense fallback={<MenuMovil titulo={titulo} modelo={modelo} />}>
                <ConInsignias>{(insignias) => <MenuMovil titulo={titulo} modelo={modelo} insignias={insignias} />}</ConInsignias>
              </Suspense>
              <MigasSeccion />
              <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                <PaletaComandos />
                <Suspense fallback={<CampanaSinConteo />}>
                  <CampanaNotificaciones />
                </Suspense>
                <MenuCuenta usuario={sesion.usuario} />
              </div>
            </header>
            <RenovadorSesion />
            <main id="contenido-panel" tabIndex={-1} className={CLASE_MAIN}>
              {children}
            </main>
          </div>
        </div>
      </ProveedorAvisos>
    </ProveedorSesionPanel>
  );
}

/** Contadores de pendientes del menú (la misma consulta en caché que alimenta la campana). */
async function ConInsignias({ children }: { children: (insignias: InsigniasNavegacion) => ReactNode }) {
  return children(await obtenerInsigniasNavegacion());
}

/** Pantalla completa para los casos sin panel (servicio caído, sin acceso). */
function PantallaAviso({
  titulo,
  icono,
  encabezado,
  texto,
  acciones,
  enlace,
}: {
  titulo: string;
  icono: ReactNode;
  encabezado: string;
  texto: string;
  acciones?: ReactNode;
  enlace?: { href: string; texto: string };
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
        <MarcaShell subtitulo={titulo} />
        {acciones}
      </header>
      <main id="contenido-panel" tabIndex={-1} className="flex flex-1 items-center justify-center p-6 outline-none">
        <div className="w-full max-w-md rounded-panel border border-border bg-card p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">{icono}</div>
          <h1 className="text-lg font-semibold text-foreground">{encabezado}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
          {enlace ? (
            <Link href={enlace.href} className="mt-5 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
              {enlace.texto}
            </Link>
          ) : null}
        </div>
      </main>
    </div>
  );
}

/** Lo primero que se pinta al entrar, hasta que Laravel confirma la sesión: la misma estructura con bloques neutros. */
function EsqueletoShell({ titulo }: { titulo: string }) {
  return (
    <div className="flex min-h-dvh" aria-busy="true" aria-label="Cargando el panel">
      <div className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex" aria-hidden="true">
        <div className="flex h-14 items-center px-4">
          <MarcaShell subtitulo={titulo} oscuro />
        </div>
        <div className="space-y-2 px-3 py-2">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <Skeleton key={n} className="h-8" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-14 border-b border-border" />
        <div className="flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Skeleton className="h-8 w-56" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-28 rounded-card" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-card" />
        </div>
      </div>
    </div>
  );
}
