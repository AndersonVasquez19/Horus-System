import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { Skeleton } from '@/components/ui/skeleton';
import type { RolPanel } from '@/features/notificaciones/tipos';
import { BotonNuevoRol, MenuRol } from '@/features/roles/acciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { etiqueta, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { agruparPermisos } from '@/lib/permisos-etiquetas';
import { permisoVisible } from '@/lib/funciones';

export const metadata = { title: 'Roles y permisos' };

/** Con tantos permisos o menos, la lista se muestra abierta. */
const PERMISOS_ABIERTOS = 16;

function Cabecera({ acciones }: { acciones?: ReactNode }) {
  return <CabeceraPagina titulo="Roles y permisos" descripcion="Perfiles de acceso y los permisos que concede cada uno." acciones={acciones} />;
}

export default function RolesPage() {
  return (
    <Suspense
      fallback={
        <>
          <Cabecera />
          <Skeleton className="h-72 rounded-card" aria-label="Cargando los roles" />
        </>
      }
    >
      <Roles />
    </Suspense>
  );
}

async function Roles() {
  const resultado = await consultarPanel<{ data: RolPanel[]; meta: { permisos: string[] } }>('compartido/roles', rutas.roles);

  if (resultado.estado === 'prohibido') return <><Cabecera /><EstadoProhibido volver={rutas.inicio} /></>;
  if (resultado.estado !== 'ok') return <><Cabecera /><EstadoError texto="Inténtalo de nuevo en unos minutos." /></>;

  const { data: roles, meta } = resultado.datos;

  return (
    <>
      <Cabecera acciones={<BotonNuevoRol permisos={meta.permisos} />} />
      {roles.length === 0 ? (
        <EstadoVacio titulo="Todavía no hay roles" texto="Crea el primero con «Nuevo rol»." />
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {roles.map((rol) => (
            <li key={rol.id}>
              <TarjetaRol rol={rol} permisos={meta.permisos} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TarjetaRol({ rol, permisos }: { rol: RolPanel; permisos: readonly string[] }) {
  const visibles = rol.permisos.filter(permisoVisible);
  const grupos = agruparPermisos(visibles);

  return (
    <Seccion
      id={`rol-${rol.id}`}
      titulo={etiqueta('rol', rol.nombre)}
      descripcion={
        <>
          <Link href={rutas.usuarios({ rol: rol.nombre })} className="font-medium text-foreground underline-offset-2 hover:underline">
            {plural(rol.usuarios, 'usuario')}
          </Link>
          {' · '}
          {plural(visibles.length, 'permiso')}
          {' · '}
          <span className="font-panel-mono text-xs">{rol.nombre}</span>
        </>
      }
      acciones={
        <>
          <EtiquetaEstado dominio="rolTipo" valor={rol.tipo} />
          <MenuRol rol={rol} permisos={permisos} />
        </>
      }
    >
      {visibles.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin permisos.</p>
      ) : (
        <details className="group" open={visibles.length <= PERMISOS_ABIERTOS}>
          <summary className="cursor-pointer rounded-sm text-sm font-medium text-primary select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Permisos por módulo ({plural(grupos.length, 'módulo')})
          </summary>
          <dl className="mt-3 space-y-3">
            {grupos.map((grupo) => (
              <div key={grupo.modulo}>
                <dt className="text-xs font-medium text-muted-foreground">{grupo.etiqueta}</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {grupo.permisos.map((permiso) => (
                    <span key={permiso.clave} className="rounded-control border border-border bg-muted/50 px-2 py-0.5 text-xs text-foreground">
                      {permiso.etiqueta}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </Seccion>
  );
}
