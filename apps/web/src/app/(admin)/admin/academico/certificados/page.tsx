import { Award } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, CampoFecha, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MenuFilaCertificado } from '@/features/academico/certificados/acciones';
import type { CertificadoResumen } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { fecha } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Certificados · Gestión académica' };

const RUTA = rutas.certificados.listado();

const LISTADO = definirListado({
  api: 'academico/certificados',
  ruta: RUTA,
  parametros: ['buscar', 'estado', 'convocatoria', 'curso_id', 'estudiante_id', 'desde', 'hasta', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-emitido_en',
});

const OPCIONES_ORDEN: Record<string, string> = {
  '-emitido_en': 'Más recientes',
  emitido_en: 'Más antiguos',
  codigo: 'Código (A–Z)',
  '-codigo': 'Código (Z–A)',
};

/** Vistas rápidas por estado: el estado se elige aquí, no en la barra de filtros. */
const PESTANAS = [
  { id: 'todos', etiqueta: 'Todos', valores: {} },
  { id: 'emitido', etiqueta: 'Emitidos', valores: { estado: 'emitido' } },
  { id: 'anulado', etiqueta: 'Anulados', valores: { estado: 'anulado' } },
] as const;

type CursoOpcion = { id: number; codigo: string; nombre: string };

export default function CertificadosPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina
        titulo="Certificados"
        descripcion="Diplomas emitidos con código verificable. Para emitir en lote, entra a la convocatoria correspondiente."
        acciones={
          <Button variant="outline" asChild>
            <Link href={rutas.convocatorias.listado()}>
              <Award aria-hidden="true" />
              Ir a convocatorias
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando certificados" />}>
        <ListadoCertificados searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const COLUMNAS: readonly ColumnaTabla<CertificadoResumen>[] = [
  {
    id: 'codigo',
    cabecera: 'Código',
    orden: 'codigo',
    principal: true,
    celda: (c) => (
      <div>
        <span className="font-panel-mono font-medium whitespace-nowrap text-foreground">{c.codigo}</span>
        <p className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground" title={c.emitido_por ? `Emitido por ${c.emitido_por}` : undefined}>
          Emitido el <span className="tabular">{fecha(c.emitido_en)}</span>
        </p>
      </div>
    ),
  },
  {
    id: 'estudiante',
    cabecera: 'Estudiante',
    celda: (c) => (
      <div className="min-w-40">
        {c.estudiante.id ? (
          <Link href={rutas.estudiantes.ficha(c.estudiante.id)} className="font-medium text-foreground hover:text-primary">
            {c.estudiante.nombre}
          </Link>
        ) : (
          <span className="font-medium text-foreground">{c.estudiante.nombre}</span>
        )}
        <p className="mt-0.5 text-xs text-muted-foreground">
          DNI <span className="font-panel-mono">{c.estudiante.dni || '—'}</span>
        </p>
      </div>
    ),
  },
  {
    id: 'curso',
    cabecera: 'Curso',
    celda: (c) => (
      <div className="min-w-40">
        <p className="text-foreground">{c.curso.nombre}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {c.edicion ? (
            <Link href={rutas.convocatorias.detalle(c.edicion.identificador)} className="hover:text-primary">
              Convocatoria <span className="font-panel-mono whitespace-nowrap">{c.edicion.codigo}</span>
            </Link>
          ) : (
            <Link href={rutas.matriculas.detalle(c.matricula_id)} className="hover:text-primary">
              Matrícula #{c.matricula_id}
            </Link>
          )}
        </p>
      </div>
    ),
  },
  {
    id: 'envio',
    cabecera: 'Envío',
    ocultarEnMovil: true,
    celda: (c) => (
      <div className="text-xs">
        {c.correo_enviado_en ? (
          <p className="text-success-fg">Correo enviado el {fecha(c.correo_enviado_en)}</p>
        ) : c.correo_error ? (
          <p className="text-danger-fg">No se pudo enviar ({c.correo_error})</p>
        ) : (
          <p className="text-muted-foreground">Sin envío</p>
        )}
        {c.motivo_excepcion ? (
          <p className="mt-0.5 max-w-40 truncate text-warning-fg" title={c.motivo_excepcion}>
            Excepción: {c.motivo_excepcion}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    id: 'estado',
    cabecera: 'Estado',
    celda: (c) => (
      <div>
        <EtiquetaEstado dominio="certificado" valor={c.estado} />
        {c.motivo_anulacion ? (
          <p className="mt-1 max-w-40 truncate text-xs text-muted-foreground" title={c.motivo_anulacion}>
            {c.motivo_anulacion}
          </p>
        ) : null}
      </div>
    ),
  },
];

async function ListadoCertificados({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: CertificadoResumen[]; meta: MetaListado & { cursos?: CursoOpcion[] } }>(l.rutaApi, l.rutaPagina);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="No se pudo cargar el registro de certificados. Inténtalo de nuevo en unos minutos." />;

  const { data: certificados, meta } = resultado.datos;
  const cursos = meta.cursos ?? [];
  const nombreCurso = (id: string) => {
    const curso = cursos.find((c) => String(c.id) === id);
    return curso ? `${curso.codigo} · ${curso.nombre}` : `#${id}`;
  };

  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado'));
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });
  const aplicados = l.aplicados({
    buscar: (v) => `Búsqueda: ${v}`,
    curso_id: (v) => `Curso: ${nombreCurso(v)}`,
    convocatoria: () => 'De una convocatoria',
    estudiante_id: (v) => `Estudiante #${v}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });

  return (
    <>
      <PestanasEnlace etiqueta="Vistas de certificados" pestanas={pestanas} activa={l.valor('estado') || 'todos'} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        ocultos={{ estado: l.valor('estado'), convocatoria: l.valor('convocatoria'), estudiante_id: l.valor('estudiante_id') }}
        busqueda={<CampoBusqueda nombre="buscar" valor={l.valor('buscar')} marcador="Código, DNI, estudiante o curso" etiqueta="Buscar certificado" />}
        acciones={<BotonExportarListado ruta="academico/certificados/exportar" rutaPdf="academico/certificados/pdf" filtros={l.consultaExportacion} permiso="certificados.ver" />}
      >
        {cursos.length > 0 ? (
          <SelectorFiltro
            nombre="curso_id"
            etiqueta="Curso"
            valor={l.valor('curso_id')}
            opciones={Object.fromEntries(cursos.map((c) => [String(c.id), `${c.codigo} · ${c.nombre}`]))}
          />
        ) : null}
        <CampoFecha nombre="desde" etiqueta="Emitido desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
        <CampoFecha nombre="hasta" etiqueta="Emitido hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
        <SelectorFiltro nombre="sort" etiqueta="Ordenar por" valor={l.orden} opciones={OPCIONES_ORDEN} todos={null} />
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

      {certificados.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún certificado coincide con los filtros"
            texto="Prueba con otro código o DNI, o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay certificados emitidos" texto="Se emiten en lote desde la pestaña Certificados de cada convocatoria." />
        )
      ) : (
        <TablaDatos
          titulo={`Certificados (${meta.total})`}
          columnas={COLUMNAS}
          filas={certificados}
          clave={(c) => c.identificador}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          acciones={(c) => <MenuFilaCertificado certificado={{ identificador: c.identificador, codigo: c.codigo, estado: c.estado }} />}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} unidad="Página" />}
          anchoMinimo="52rem"
        />
      )}
    </>
  );
}
