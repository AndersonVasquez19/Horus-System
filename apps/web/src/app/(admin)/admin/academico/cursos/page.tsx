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
import { EsqueletoFichaModal, ModalFicha } from '@/features/academico/comun/ficha-modal';
import { BotonNuevoCurso, MenuFilaCurso } from '@/features/academico/cursos/acciones';
import { ContenidoFichaCurso } from '@/features/academico/cursos/ficha/contenido';
import type { CursoResumen } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { ETIQUETAS, etiqueta, moneda, numero, plural } from '@/lib/panel/formato';
import { definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Cursos · Gestión académica' };

const RUTA = rutas.cursos.listado();

const LISTADO = definirListado({
  api: 'academico/cursos',
  ruta: RUTA,
  parametros: ['busqueda', 'estado', 'modalidad', 'categoria', 'publicado', 'eliminados', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: 'nombre',
});

const OPCIONES_ORDEN: Record<string, string> = {
  nombre: 'Nombre (A–Z)',
  '-nombre': 'Nombre (Z–A)',
  codigo: 'Código (A–Z)',
  '-codigo': 'Código (Z–A)',
  precio: 'Menor precio',
  '-precio': 'Mayor precio',
  duracion: 'Menor duración',
  '-duracion': 'Mayor duración',
  '-cupos_libres': 'Más cupos libres',
  '-creado': 'Más recientes',
  creado: 'Más antiguos',
};

const OPCIONES_PUBLICACION: Record<string, string> = { '1': 'Publicados', '0': 'No publicados' };

/** Vistas rápidas: el estado y los eliminados se eligen aquí, no en la barra de filtros. */
const PESTANAS = [
  { id: 'todos', etiqueta: 'Todos', valores: {} },
  { id: 'activo', etiqueta: 'Activos', valores: { estado: 'activo' } },
  { id: 'inactivo', etiqueta: 'Inactivos', valores: { estado: 'inactivo' } },
  { id: 'eliminados', etiqueta: 'Eliminados', valores: { eliminados: '1' } },
] as const;

export default function CursosPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina titulo="Cursos" descripcion="Oferta académica. «Estado» indica si se puede matricular; «Publicación web», si aparece en la web; los cupos son los de sus convocatorias abiertas." acciones={<BotonNuevoCurso />} />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando cursos" />}>
        <ListadoCursos searchParams={searchParams} />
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
  const volverA = ver === '' ? RUTA : rutas.cursos.ficha(ver, LISTADO.leer(parametros).consultaApi);

  return (
    <ModalFicha ver={ver === '' ? null : ver} titulo="Ficha del curso" listado={RUTA}>
      {ver === '' ? null : (
        <Suspense key={ver} fallback={<EsqueletoFichaModal etiqueta="Cargando el curso" />}>
          <ContenidoFichaCurso id={ver} volverA={volverA} />
        </Suspense>
      )}
    </ModalFicha>
  );
}

function columnas(consulta: string): readonly ColumnaTabla<CursoResumen>[] {
  return [
    {
      id: 'curso',
      cabecera: 'Curso',
      orden: 'nombre',
      principal: true,
      celda: (c) => (
        <div className="min-w-0">
          <Link href={rutas.cursos.ficha(c.id, consulta)} scroll={false} className="font-medium text-foreground hover:text-primary">
            {c.nombre}
          </Link>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span className="font-panel-mono">{c.codigo}</span> · {etiqueta('categoria', c.categoria)}
          </p>
        </div>
      ),
    },
    { id: 'modalidad', cabecera: 'Modalidad', celda: (c) => <span className="text-muted-foreground">{etiqueta('modalidad', c.modalidad)}</span> },
    { id: 'duracion', cabecera: 'Duración', orden: 'duracion', alinear: 'derecha', ocultarEnMovil: true, celda: (c) => <span className="whitespace-nowrap text-muted-foreground">{numero(c.duracion_horas)} h</span> },
    { id: 'precio', cabecera: 'Precio', orden: 'precio', alinear: 'derecha', celda: (c) => <span className="font-medium whitespace-nowrap">{moneda(c.precio)}</span> },
    {
      // Los cupos viven en las convocatorias: el curso muestra los libres de sus convocatorias abiertas o en curso.
      id: 'cupos',
      cabecera: 'Cupos libres',
      orden: 'cupos_libres',
      alinear: 'derecha',
      celda: (c) =>
        c.convocatorias_abiertas > 0 ? (
          <div className="whitespace-nowrap">
            <span className="font-medium">{numero(c.cupos_libres)}</span>
            <p className="text-xs text-muted-foreground">{plural(c.convocatorias_abiertas, 'convocatoria abierta', 'convocatorias abiertas')}</p>
          </div>
        ) : (
          <span className="text-xs whitespace-nowrap text-muted-foreground">Sin convocatoria abierta</span>
        ),
    },
    {
      id: 'publicacion',
      cabecera: 'Publicación web',
      // Un curso eliminado nunca se ve en la web ni en el chatbot, aunque conserve su ficha autorizada para cuando se restaure.
      celda: (c) =>
        c.eliminado ? (
          <EtiquetaTono tono="neutro" texto="Oculto (curso eliminado)" />
        ) : (
          <EtiquetaEstado dominio="visibilidad" valor={c.publicado ? 'publicado' : 'privado'} />
        ),
    },
    {
      id: 'estado',
      cabecera: 'Estado',
      celda: (c) => (c.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminado" /> : <EtiquetaEstado dominio="curso" valor={c.estado} />),
    },
  ];
}

async function ListadoCursos({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: CursoResumen[]; meta: MetaListado }>(l.rutaApi, l.rutaPagina);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const { data: cursos, meta } = resultado.datos;

  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado' && n !== 'eliminados'));
  const vistaActiva = l.valor('eliminados') === '1' ? 'eliminados' : l.valor('estado') || 'todos';
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });
  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    modalidad: (v) => `Modalidad: ${etiqueta('modalidad', v)}`,
    categoria: (v) => `Categoría: ${etiqueta('categoria', v)}`,
    publicado: (v) => OPCIONES_PUBLICACION[v] ?? v,
  });

  return (
    <>
      <PestanasEnlace etiqueta="Vistas de cursos" pestanas={pestanas} activa={vistaActiva} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        ocultos={{ estado: l.valor('estado'), eliminados: l.valor('eliminados') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Código o nombre" />}
        acciones={<BotonExportarListado ruta="academico/cursos/exportar" rutaPdf="academico/cursos/pdf" filtros={l.consultaExportacion} permiso="cursos.ver" />}
        opcionesVista={
          <>
            <SelectorFiltro nombre="sort" etiqueta="Ordenar por" valor={l.orden} opciones={OPCIONES_ORDEN} todos={null} />
            <SelectorPorPagina valor={l.valor('per_page')} />
          </>
        }
      >
        <SelectorFiltro nombre="modalidad" etiqueta="Modalidad" valor={l.valor('modalidad')} opciones={ETIQUETAS.modalidad} />
        <SelectorFiltro nombre="categoria" etiqueta="Categoría" valor={l.valor('categoria')} opciones={ETIQUETAS.categoria} />
        <SelectorFiltro nombre="publicado" etiqueta="Publicación" valor={l.valor('publicado')} opciones={OPCIONES_PUBLICACION} />
      </BarraFiltros>

      {cursos.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún curso coincide con los filtros"
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay cursos registrados" texto="Registra el primero con «Nuevo curso»." />
        )
      ) : (
        <TablaDatos
          titulo={`Cursos (${meta.total})`}
          columnas={columnas(l.consultaApi)}
          filas={cursos}
          clave={(c) => c.id}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(c) => <MenuFilaCurso curso={c} hrefFicha={rutas.cursos.ficha(c.id, l.consultaApi)} />}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} unidad="Página" />}
          anchoMinimo="52rem"
        />
      )}
    </>
  );
}
