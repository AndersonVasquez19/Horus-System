import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { UsuarioPanel } from '@/features/notificaciones/tipos';
import { BotonNuevoUsuario, MenuFilaUsuario } from '@/features/usuarios/acciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { etiqueta, fecha } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { ROL_ADMIN } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Usuarios · Gestión académica' };

const RUTA = rutas.usuarios();

const LISTADO = definirListado({
  api: 'compartido/usuarios',
  ruta: RUTA,
  parametros: ['busqueda', 'rol', 'estado', 'eliminados', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: 'nombre',
});

/** Vistas rápidas: la suspensión y la baja se eligen aquí; el filtro «Correo» queda para la vista de activas. */
const PESTANAS = [
  { id: 'activas', etiqueta: 'Activas', valores: {} },
  { id: 'suspendidas', etiqueta: 'Suspendidas', valores: { estado: 'suspendido' } },
  { id: 'baja', etiqueta: 'Dadas de baja', valores: { eliminados: '1' } },
] as const;

const OPCIONES_CORREO: Record<string, string> = { verificado: 'Verificado', no_verificado: 'Sin verificar' };
/** Roles base del sistema: aparecen en el filtro aunque ninguna fila de esta página los tenga. */
const ROLES_BASE = [ROL_ADMIN, 'coordinador', 'secretaria'];

export default function UsuariosPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense
      fallback={
        <>
          <Cabecera />
          <Skeleton className="h-96 rounded-card" aria-label="Cargando los usuarios" />
        </>
      }
    >
      <ListadoUsuarios searchParams={searchParams} />
    </Suspense>
  );
}

function Cabecera({ roles }: { roles?: readonly string[] }) {
  return (
    <CabeceraPagina
      titulo="Usuarios"
      descripcion="Cuentas del personal y los roles que determinan su acceso."
      acciones={roles ? <BotonNuevoUsuario roles={roles} /> : undefined}
    />
  );
}

const COLUMNAS: readonly ColumnaTabla<UsuarioPanel>[] = [
  {
    id: 'nombre',
    cabecera: 'Usuario',
    orden: 'nombre',
    principal: true,
    celda: (u) => (
      <div className="min-w-48">
        <p className="font-medium text-foreground">{u.nombre}</p>
        <p className="mt-0.5 text-xs break-all text-muted-foreground">{u.email}</p>
      </div>
    ),
  },
  {
    id: 'roles',
    cabecera: 'Roles',
    celda: (u) =>
      u.roles.length === 0 ? (
        <span className="text-muted-foreground">Sin roles</span>
      ) : (
        <span className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <EtiquetaTono key={r} tono={r === ROL_ADMIN ? 'info' : 'neutro'} texto={etiqueta('rol', r)} />
          ))}
        </span>
      ),
  },
  {
    id: 'estado',
    cabecera: 'Estado',
    celda: (u) => (
      <span className="flex flex-wrap gap-1">
        <EtiquetaEstado dominio="usuario" valor={u.eliminado ? 'baja' : u.suspendido ? 'suspendido' : u.verificado ? 'verificado' : 'no_verificado'} />
        {u.debe_cambiar_clave ? <EtiquetaTono tono="aviso" texto="Clave temporal" /> : null}
        {u.two_factor_habilitado ? <EtiquetaTono tono="info" texto="2FA" /> : null}
      </span>
    ),
  },
  {
    id: 'creado',
    cabecera: 'Registrado',
    orden: 'creado',
    ocultarEnMovil: true,
    celda: (u) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(u.creado_en)}</span>,
  },
];

async function ListadoUsuarios({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const [usuarios, asignables] = await Promise.all([
    consultarPanel<{ data: UsuarioPanel[]; meta: MetaListado }>(l.rutaApi, l.rutaPagina),
    // Sin `usuarios.crear` ni `usuarios.editar` Laravel responde 403: no hay formularios que alimentar.
    consultarPanel<{ data: string[] }>('compartido/usuarios/roles-asignables', RUTA),
  ]);

  if (usuarios.estado === 'prohibido') return <><Cabecera /><EstadoProhibido volver={rutas.inicio} /></>;
  if (usuarios.estado !== 'ok') return <><Cabecera /><EstadoError texto="Inténtalo de nuevo en unos minutos." /></>;

  const roles = asignables.estado === 'ok' ? asignables.datos.data : [];
  const { data: filas, meta } = usuarios.datos;

  const vista = l.valor('eliminados') === '1' ? 'baja' : l.valor('estado') === 'suspendido' ? 'suspendidas' : 'activas';
  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado' && n !== 'eliminados'));
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });

  const opcionesRol: Record<string, string> = Object.fromEntries(
    [...new Set([...ROLES_BASE, ...roles, ...filas.flatMap((u) => u.roles)])].map((r) => [r, etiqueta('rol', r)]),
  );
  opcionesRol.sin_rol = 'Sin rol';

  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    rol: (v) => `Rol: ${opcionesRol[v] ?? v}`,
    ...(vista === 'activas' ? { estado: (v: string) => `Correo: ${OPCIONES_CORREO[v] ?? v}` } : {}),
  });
  const hayFiltros = aplicados.length > 0;
  const valoresVista: Record<string, string> = PESTANAS.find((p) => p.id === vista)?.valores ?? {};
  const rutaLimpia = rutas.usuarios(valoresVista);

  return (
    <>
      <Cabecera roles={roles} />
      <PestanasEnlace etiqueta="Vistas de usuarios" pestanas={pestanas} activa={vista} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        rutaLimpiar={rutaLimpia}
        aplicados={aplicados}
        ocultos={{ eliminados: l.valor('eliminados'), ...(vista === 'suspendidas' ? { estado: 'suspendido' } : {}) }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Nombre o correo" etiqueta="Buscar usuario" />}
        acciones={<BotonExportarListado ruta="compartido/usuarios/exportar" filtros={l.consultaExportacion} permiso="usuarios.ver" />}
      >
        <SelectorFiltro nombre="rol" etiqueta="Rol" valor={l.valor('rol')} opciones={opcionesRol} />
        {vista === 'activas' ? <SelectorFiltro nombre="estado" etiqueta="Correo" valor={l.valor('estado')} opciones={OPCIONES_CORREO} /> : null}
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

      {filas.length === 0 ? (
        hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún usuario coincide con los filtros"
            texto="Prueba con otro nombre, correo o rol."
            accion={
              <Button variant="outline" asChild>
                <Link href={rutaLimpia}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : vista === 'activas' ? (
          <EstadoVacio titulo="Todavía no hay usuarios" texto="Registra la primera cuenta con «Nuevo usuario»." />
        ) : (
          <EstadoVacio titulo={vista === 'baja' ? 'No hay cuentas dadas de baja' : 'No hay cuentas suspendidas'} />
        )
      ) : (
        <TablaDatos
          titulo={`Usuarios (${meta.total})`}
          columnas={COLUMNAS}
          filas={filas}
          clave={(u) => u.id}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(u) => <MenuFilaUsuario usuario={u} roles={roles} />}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} />}
          anchoMinimo="44rem"
        />
      )}
    </>
  );
}
