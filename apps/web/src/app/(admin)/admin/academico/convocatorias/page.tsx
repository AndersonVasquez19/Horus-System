import Link from 'next/link';
import { Suspense } from 'react';
import { MenuFilaConvocatoria } from '@/features/academico/convocatorias/eliminar-convocatoria';
import { BotonNuevaConvocatoria } from '@/features/academico/convocatorias/formulario-convocatoria';
import { BarraFiltros, CampoBusqueda, CampoFecha, RangoFechas, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { BarraProgreso } from '@/components/panel/barra-progreso';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ConvocatoriaResumen } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { opcionesEstado } from '@/lib/panel/estados';
import { etiqueta, fecha } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Convocatorias · Gestión académica' };

const RUTA = rutas.convocatorias.listado();

const LISTADO = definirListado({
  api: 'academico/convocatorias',
  ruta: RUTA,
  parametros: ['busqueda', 'estado', 'curso_id', 'desde', 'hasta', 'vigentes', 'atencion', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-inicio',
});

const OPCIONES_ORDEN: Record<string, string> = {
  '-inicio': 'Inicio más reciente',
  inicio: 'Inicio más antiguo',
  codigo: 'Código',
  '-creado': 'Registradas últimamente',
};

/** Vistas rápidas: cada una reemplaza a las demás y conserva el resto de filtros. */
const PESTANAS = [
  { id: 'todas', etiqueta: 'Todas', valores: {} },
  { id: 'vigentes', etiqueta: 'Vigentes', valores: { vigentes: '1' } },
  { id: 'atencion', etiqueta: 'Requieren atención', valores: { atencion: '1' } },
] as const;

interface MetaConvocatorias extends MetaListado {
  cursos?: { id: number; codigo: string; nombre: string }[];
}

export default function ConvocatoriasPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina
        titulo="Convocatorias"
        descripcion="Control de cupos disponibles, fechas y horarios por convocatoria."
        acciones={<BotonNuevaConvocatoria />}
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando convocatorias" />}>
        <ListadoConvocatorias searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const COLUMNAS: readonly ColumnaTabla<ConvocatoriaResumen>[] = [
  {
    id: 'convocatoria',
    cabecera: 'Convocatoria',
    orden: 'codigo',
    principal: true,
    celda: (c) => (
      <div className="min-w-0">
        <Link href={rutas.convocatorias.detalle(c.identificador)} className="font-medium text-foreground hover:text-primary">
          {c.nombre ?? c.codigo}
        </Link>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span className="font-panel-mono">{c.codigo}</span>
          {/* El nombre de la convocatoria es propio; el del curso se muestra al día por si cambió después. */}
          {c.curso ? ` · ${c.curso.codigo} · ${c.curso.nombre}` : null}
        </p>
        {(c.avisos ?? []).length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {(c.avisos ?? []).map((aviso) => (
              <EtiquetaTono key={aviso} tono="aviso" texto={aviso} />
            ))}
          </div>
        ) : null}
      </div>
    ),
  },
  { id: 'estado', cabecera: 'Estado', celda: (c) => <EtiquetaEstado dominio="convocatoria" valor={c.estado} /> },
  { id: 'modalidad', cabecera: 'Modalidad', ocultarEnMovil: true, celda: (c) => <span className="text-muted-foreground">{etiqueta('modalidad', c.modalidad)}</span> },
  {
    id: 'periodo',
    cabecera: 'Periodo',
    orden: 'inicio',
    celda: (c) => (
      <span className="whitespace-nowrap text-muted-foreground tabular">
        {fecha(c.fecha_inicio)} – {fecha(c.fecha_fin)}
      </span>
    ),
  },
  { id: 'cupos', cabecera: 'Cupos', alinear: 'derecha', celda: (c) => <CeldaCupos convocatoria={c} /> },
];

/**
 * Ocupación con barra y cifra; una convocatoria sin cupos se marca «Llena». Una cancelada o cerrada ya no matricula:
 * mostrar cupos «libres» confundiría, así que solo se indica la cifra ocupada.
 */
function CeldaCupos({ convocatoria: c }: { convocatoria: ConvocatoriaResumen }) {
  if (c.estado === 'cancelada' || c.estado === 'cerrada') {
    const ocupadosFinal = Math.max(0, c.cupos.maximos - c.cupos.disponibles);
    return (
      <span className="text-xs whitespace-nowrap text-muted-foreground tabular">
        {c.estado === 'cancelada' ? 'Sin cupos (cancelada)' : `Cerrada · ${ocupadosFinal} de ${c.cupos.maximos}`}
      </span>
    );
  }
  const ocupados = Math.max(0, c.cupos.maximos - c.cupos.disponibles);
  const llena = c.cupos.disponibles <= 0;
  return (
    <div className="inline-flex items-center justify-end gap-2">
      <BarraProgreso valor={ocupados} total={c.cupos.maximos} etiqueta={`Cupos ocupados de ${c.codigo}`} tono={llena ? 'peligro' : 'primario'} className="w-16" />
      {llena ? (
        <EtiquetaTono tono="peligro" texto={`Llena (${c.cupos.maximos})`} />
      ) : (
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular">
          {c.cupos.disponibles} libres de {c.cupos.maximos}
        </span>
      )}
    </div>
  );
}

async function ListadoConvocatorias({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: ConvocatoriaResumen[]; meta: MetaConvocatorias }>(l.rutaApi, l.rutaPagina);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const { data: convocatorias, meta } = resultado.datos;
  const cursos = Object.fromEntries((meta.cursos ?? []).map((c) => [String(c.id), `${c.codigo} · ${c.nombre}`]));

  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'vigentes' && n !== 'atencion'));
  const vistaActiva = l.valor('atencion') === '1' ? 'atencion' : l.valor('vigentes') === '1' ? 'vigentes' : 'todas';
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });

  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    curso_id: (v) => `Curso: ${cursos[v] ?? v}`,
    estado: (v) => `Estado: ${etiqueta('estadoConvocatoria', v)}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });

  return (
    <>
      <PestanasEnlace etiqueta="Vistas de convocatorias" pestanas={pestanas} activa={vistaActiva} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        ocultos={{ vigentes: l.valor('vigentes'), atencion: l.valor('atencion') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Código o nombre" />}
        acciones={
          <BotonExportarListado
            ruta="academico/convocatorias/exportar"
            rutaPdf="academico/convocatorias/pdf"
            filtros={l.consultaExportacion}
            permiso="convocatorias.ver"
          />
        }
        opcionesVista={
          <>
            <SelectorFiltro nombre="sort" etiqueta="Ordenar por" valor={l.orden} opciones={OPCIONES_ORDEN} todos={null} />
            <SelectorPorPagina valor={l.valor('per_page')} />
          </>
        }
      >
        {Object.keys(cursos).length > 0 ? <SelectorFiltro nombre="curso_id" etiqueta="Curso" valor={l.valor('curso_id')} opciones={cursos} /> : null}
        <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={opcionesEstado('convocatoria')} />
        <RangoFechas>
          <CampoFecha nombre="desde" etiqueta="Inicio desde" valor={l.valor('desde')} />
          <CampoFecha nombre="hasta" etiqueta="Inicio hasta" valor={l.valor('hasta')} />
        </RangoFechas>
      </BarraFiltros>

      {convocatorias.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ninguna convocatoria coincide con los filtros"
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay convocatorias" texto="Usa «Nueva convocatoria» para abrir un curso con sus cupos, fechas y horarios." />
        )
      ) : (
        <TablaDatos
          titulo={`Convocatorias (${meta.total})`}
          columnas={COLUMNAS}
          filas={convocatorias}
          clave={(c) => c.identificador}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(c) => (
            <MenuFilaConvocatoria
              convocatoria={c}
              elementos={[
                { tipo: 'enlace', etiqueta: 'Abrir convocatoria', href: rutas.convocatorias.detalle(c.identificador) },
                ...(c.curso ? [{ tipo: 'enlace' as const, etiqueta: 'Ver curso', href: rutas.cursos.detalle(c.curso.id) }] : []),
                { tipo: 'copiar', etiqueta: 'Copiar código', valor: c.codigo, aviso: `Código ${c.codigo} copiado.` },
              ]}
            />
          )}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} unidad="Página" />}
          anchoMinimo="56rem"
        />
      )}
    </>
  );
}
