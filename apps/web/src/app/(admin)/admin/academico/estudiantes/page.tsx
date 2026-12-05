import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { CeldaCorreo, CeldaTelefono } from '@/components/panel/celdas-contacto';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EsqueletoFichaModal, ModalFicha } from '@/features/academico/comun/ficha-modal';
import { BotonNuevoEstudiante, MenuFilaEstudiante } from '@/features/academico/estudiantes/acciones';
import { ContenidoFichaEstudiante } from '@/features/academico/estudiantes/ficha/contenido';
import { BotonImportarEstudiantes } from '@/features/academico/estudiantes/importar-estudiantes';
import type { EstudianteResumen } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeEstudiante } from '@/lib/panel/contacto';
import { fecha } from '@/lib/panel/formato';
import { definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Estudiantes · Gestión académica' };

const RUTA = rutas.estudiantes.listado();

const LISTADO = definirListado({
  api: 'academico/estudiantes',
  ruta: RUTA,
  parametros: ['busqueda', 'estado', 'eliminados', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: 'apellidos',
});

const OPCIONES_ORDEN: Record<string, string> = {
  apellidos: 'Apellidos (A–Z)',
  '-apellidos': 'Apellidos (Z–A)',
  dni: 'DNI (asc.)',
  '-dni': 'DNI (desc.)',
  '-creado': 'Más recientes',
  creado: 'Más antiguos',
};

/** Vistas rápidas: el estado y los eliminados se eligen aquí, no en la barra de filtros. */
const PESTANAS = [
  { id: 'todos', etiqueta: 'Todos', valores: {} },
  { id: 'activo', etiqueta: 'Activos', valores: { estado: 'activo' } },
  { id: 'inactivo', etiqueta: 'Inactivos', valores: { estado: 'inactivo' } },
  { id: 'eliminados', etiqueta: 'Eliminados', valores: { eliminados: '1' } },
] as const;

export default function EstudiantesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina
        titulo="Estudiantes"
        descripcion="Registro de estudiantes, sus datos de contacto y su estado."
        acciones={
          <>
            <BotonImportarEstudiantes />
            <BotonNuevoEstudiante />
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando estudiantes" />}>
        <ListadoEstudiantes searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <FichaDeLaDireccion searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** El modal de la ficha, abierto por `?ver=<id>`. Va aparte del listado: abrirlo no cambia lo que se ve detrás. */
async function FichaDeLaDireccion({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const ver = parametro(parametros, 'ver').slice(0, 20);
  const volverA = ver === '' ? RUTA : rutas.estudiantes.ficha(ver, LISTADO.leer(parametros).consultaApi);

  return (
    <ModalFicha ver={ver === '' ? null : ver} titulo="Ficha del estudiante" listado={RUTA}>
      {ver === '' ? null : (
        <Suspense key={ver} fallback={<EsqueletoFichaModal etiqueta="Cargando el estudiante" />}>
          <ContenidoFichaEstudiante id={ver} volverA={volverA} />
        </Suspense>
      )}
    </ModalFicha>
  );
}

function columnas(consulta: string): readonly ColumnaTabla<EstudianteResumen>[] {
  return [
    {
      id: 'estudiante',
      cabecera: 'Estudiante',
      orden: 'apellidos',
      principal: true,
      celda: (e) => (
        <div className="min-w-0">
          <Link href={rutas.estudiantes.ficha(e.id, consulta)} scroll={false} className="font-medium text-foreground hover:text-primary">
            {e.apellidos}, {e.nombres}
          </Link>
          <p className="mt-0.5 font-panel-mono text-xs text-muted-foreground tabular">DNI {e.dni}</p>
        </div>
      ),
    },
    {
      id: 'contacto',
      cabecera: 'Contacto',
      celda: (e) => (
        <div className="flex flex-col gap-1">
          <CeldaCorreo email={e.email} conMailto />
          <CeldaTelefono telefono={e.telefono} mensajeWa={mensajeEstudiante({ nombre: `${e.nombres} ${e.apellidos}`.trim() })} />
        </div>
      ),
    },
    {
      id: 'registrado',
      cabecera: 'Registrado',
      orden: 'creado',
      ocultarEnMovil: true,
      celda: (e) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(e.creado_en)}</span>,
    },
    {
      id: 'estado',
      cabecera: 'Estado',
      celda: (e) => (
        <div className="flex flex-wrap gap-1">
          <EtiquetaEstado dominio="estudiante" valor={e.estado} />
          {e.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminado" /> : null}
        </div>
      ),
    },
  ];
}

async function ListadoEstudiantes({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: EstudianteResumen[]; meta: MetaListado }>(l.rutaApi, l.rutaPagina);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const { data: estudiantes, meta } = resultado.datos;

  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado' && n !== 'eliminados'));
  const vistaActiva = l.valor('eliminados') === '1' ? 'eliminados' : l.valor('estado') || 'todos';
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });
  const aplicados = l.aplicados({ busqueda: (v) => `Búsqueda: ${v}` });

  return (
    <>
      <PestanasEnlace etiqueta="Vistas de estudiantes" pestanas={pestanas} activa={vistaActiva} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        ocultos={{ estado: l.valor('estado'), eliminados: l.valor('eliminados') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="DNI, teléfono, nombres o apellidos" />}
        acciones={<BotonExportarListado ruta="academico/estudiantes/exportar" rutaPdf="academico/estudiantes/pdf" filtros={l.consultaExportacion} permiso="estudiantes.ver" />}
      >
        <SelectorFiltro nombre="sort" etiqueta="Ordenar por" valor={l.orden} opciones={OPCIONES_ORDEN} todos={null} />
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

      {estudiantes.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún estudiante coincide con los filtros"
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay estudiantes registrados" texto="Registra el primero con «Nuevo estudiante» o impórtalos desde una planilla Excel." />
        )
      ) : (
        <TablaDatos
          titulo={`Estudiantes (${meta.total})`}
          columnas={columnas(l.consultaApi)}
          filas={estudiantes}
          clave={(e) => e.id}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(e) => <MenuFilaEstudiante estudiante={e} hrefFicha={rutas.estudiantes.ficha(e.id, l.consultaApi)} />}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} unidad="Página" />}
        />
      )}
    </>
  );
}
