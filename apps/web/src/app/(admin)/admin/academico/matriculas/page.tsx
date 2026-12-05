import Link from 'next/link';
import { Suspense } from 'react';
import { AccionesListadoMatriculas, BotonNuevaMatriculaVacio, ETIQUETAS_OPERATIVAS, MenuFilaMatricula } from '@/features/academico/matriculas/acciones';
import { BarraFiltros, CampoBusqueda, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { CeldaTelefono } from '@/components/panel/celdas-contacto';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { MatriculaResumen } from '@/features/academico/tipos';
import { CeldaCobro } from '@/features/academico/matriculas/celda-cobro';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeBienvenida } from '@/lib/panel/contacto';
import { fecha } from '@/lib/panel/formato';
import { consulta, definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Matrículas · Gestión académica' };

const RUTA = rutas.matriculas.listado();

const LISTADO = definirListado({
  api: 'academico/matriculas',
  ruta: RUTA,
  parametros: ['busqueda', 'estado', 'curso_id', 'convocatoria', 'estado_cobro', 'eliminados', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-fecha',
});

/** Lo que acepta la exportación a Excel (allowlist del BFF): los filtros, sin orden ni página. */
const FILTROS_EXPORTACION = ['busqueda', 'estado', 'curso_id', 'convocatoria', 'estado_cobro', 'eliminados'] as const;

const OPCIONES_COBRO: Record<string, string> = {
  con_saldo: 'Con saldo pendiente',
  pendiente: 'Pendiente (sin pagos)',
  parcial: 'Pago parcial',
  pagada: 'Pagado',
  anulada: 'Cobro anulado',
  sin_obligacion: 'Sin cobro',
};

const OPCIONES_ORDEN: Record<string, string> = {
  '-fecha': 'Más recientes',
  fecha: 'Más antiguas',
  '-creado': 'Registradas últimamente',
  estado: 'Estado',
};

const PESTANAS = [
  { id: 'todas', etiqueta: 'Todas', valores: {} },
  { id: 'pendiente', etiqueta: 'Pendientes', valores: { estado: 'pendiente' } },
  { id: 'pagada', etiqueta: 'Pagadas', valores: { estado: 'pagada' } },
  { id: 'anulada', etiqueta: 'Anuladas', valores: { estado: 'anulada' } },
  { id: 'eliminadas', etiqueta: 'Eliminadas', valores: { eliminados: '1' } },
] as const;

interface MetaMatriculas extends MetaListado {
  convocatorias?: { identificador: string; codigo: string; nombre: string | null }[];
}

export default function MatriculasPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando matrículas" />}>
      <ListadoMatriculas searchParams={searchParams} />
    </Suspense>
  );
}

const COLUMNAS: readonly ColumnaTabla<MatriculaResumen>[] = [
  {
    id: 'estudiante',
    cabecera: 'Estudiante',
    principal: true,
    celda: (m) => (
      <div className="min-w-0">
        <Link href={rutas.matriculas.detalle(m.id)} className="font-medium text-foreground hover:text-primary">
          {m.estudiante?.nombre ?? 'Estudiante no disponible'}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-panel-mono tabular">{`#${m.id}${m.estudiante?.dni ? ` · ${m.estudiante.dni}` : ''}`}</span>
          {m.etiqueta ? <EtiquetaTono tono="info" texto={ETIQUETAS_OPERATIVAS[m.etiqueta] ?? m.etiqueta} /> : null}
        </div>
      </div>
    ),
  },
  {
    id: 'curso',
    cabecera: 'Curso y convocatoria',
    celda: (m) => (
      <div className="min-w-0">
        <p className="text-foreground">{m.curso?.nombre ?? '—'}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {m.curso?.codigo ? <span className="font-panel-mono">{m.curso.codigo}</span> : null}
          {m.curso?.codigo ? ' · ' : null}
          {m.convocatoria ? (
            <Link href={rutas.convocatorias.detalle(m.convocatoria.identificador)} className="font-panel-mono text-primary hover:underline">
              {m.convocatoria.codigo}
            </Link>
          ) : (
            'Sin convocatoria'
          )}
        </p>
      </div>
    ),
  },
  {
    id: 'contacto',
    cabecera: 'Contacto',
    ocultarEnMovil: true,
    celda: (m) => (
      <CeldaTelefono
        telefono={m.estudiante?.telefono}
        mensajeWa={mensajeBienvenida({ nombre: m.estudiante?.nombre ?? 'Estudiante', curso: m.curso?.nombre ?? 'nuestro curso', edicion: m.convocatoria?.codigo })}
      />
    ),
  },
  { id: 'fecha', cabecera: 'Fecha', orden: 'fecha', celda: (m) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(m.fecha)}</span> },
  { id: 'pago', cabecera: 'Pago', celda: (m) => <CeldaCobro m={m} /> },
  {
    id: 'estado',
    cabecera: 'Estado',
    orden: 'estado',
    celda: (m) => (
      <div className="flex flex-wrap gap-1">
        <EtiquetaEstado dominio="matricula" valor={m.estado} />
        {m.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminada" /> : null}
      </div>
    ),
  },
];

async function ListadoMatriculas({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: MatriculaResumen[]; meta: MetaMatriculas }>(l.rutaApi, l.rutaPagina);

  const cabecera = (
    <CabeceraPagina
      titulo="Matrículas"
      descripcion="Inscripciones por estudiante y convocatoria, con su pago y su estado."
      acciones={
        <AccionesListadoMatriculas
          filtros={consulta(parametros, FILTROS_EXPORTACION)}
          abrirNuevaInicial={parametro(parametros, 'nueva') === '1'}
          estudianteInicialId={parametro(parametros, 'estudiante_id') || null}
          cursoInicialId={parametro(parametros, 'pre_curso_id') || null}
        />
      }
    />
  );

  if (resultado.estado === 'prohibido') return <>{cabecera}<EstadoProhibido /></>;
  if (resultado.estado !== 'ok') return <>{cabecera}<EstadoError /></>;

  const { data: matriculas, meta } = resultado.datos;
  const convocatorias = Object.fromEntries((meta.convocatorias ?? []).map((c) => [c.identificador, c.nombre ? `${c.codigo} · ${c.nombre}` : c.codigo]));
  const nombreCurso = l.valor('curso_id') !== '' ? (matriculas[0]?.curso?.nombre ?? `Curso #${l.valor('curso_id')}`) : '';

  // Las pestañas reemplazan estado y «eliminadas»; conservan el resto de filtros y vuelven a la primera página.
  const sinEstado = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado' && n !== 'eliminados'));
  const pestanaActiva = l.valor('eliminados') === '1' ? 'eliminadas' : l.valor('estado') || 'todas';
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinEstado, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });

  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    curso_id: () => `Curso: ${nombreCurso}`,
    convocatoria: (v) => `Convocatoria: ${convocatorias[v] ?? v}`,
    estado_cobro: (v) => `Pago: ${OPCIONES_COBRO[v] ?? v}`,
  });

  return (
    <>
      {cabecera}
      <PestanasEnlace etiqueta="Estado de las matrículas" pestanas={pestanas} activa={pestanaActiva} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        ocultos={{ estado: l.valor('estado'), eliminados: l.valor('eliminados'), curso_id: l.valor('curso_id') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Estudiante, DNI, teléfono o curso" />}
      >
        {Object.keys(convocatorias).length > 0 ? <SelectorFiltro nombre="convocatoria" etiqueta="Convocatoria" valor={l.valor('convocatoria')} opciones={convocatorias} todos="Todas" /> : null}
        <SelectorFiltro nombre="estado_cobro" etiqueta="Pago" valor={l.valor('estado_cobro')} opciones={OPCIONES_COBRO} />
        <SelectorFiltro nombre="sort" etiqueta="Ordenar por" valor={l.orden} opciones={OPCIONES_ORDEN} todos={null} />
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

      {matriculas.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ninguna matrícula coincide con los filtros"
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio
            titulo="Todavía no hay matrículas"
            texto="Registra una matrícula para reservar cupo en una convocatoria y seguir su pago."
            accion={<BotonNuevaMatriculaVacio />}
          />
        )
      ) : (
        <TablaDatos
          titulo={`Matrículas (${meta.total})`}
          columnas={COLUMNAS}
          filas={matriculas}
          clave={(m) => m.id}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(m) => <MenuFilaMatricula matricula={{ id: m.id, estado: m.estado, eliminado: Boolean(m.eliminado) }} />}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} unidad="Página" />}
          anchoMinimo="60rem"
        />
      )}
    </>
  );
}
