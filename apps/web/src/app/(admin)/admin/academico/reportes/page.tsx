import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { BarraFiltros, CampoBusqueda, CampoFecha, SelectorFiltro } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { Paginacion } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { Tarjeta } from '@/components/panel/seccion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BotonExportarPagos } from '@/features/academico/pagos/caja-y-documentos';
import { AccionesReporte } from '@/features/academico/reportes/acciones';
import {
  consultaReporte,
  ETIQUETA_FECHA,
  FILTROS_REPORTE,
  filtrosDeLaPagina,
  interpretarReporte,
  MARCADOR_BUSQUEDA,
  opcionesEstadoDe,
  rutaDeTipo,
  TIPOS_REPORTE,
  tipoDeUrl,
  tipoEnUrl,
  type RespuestaReporte,
  type TipoReporte,
} from '@/features/academico/reportes/definicion';
import { ResumenReporte } from '@/features/academico/reportes/resumen';
import { TablaReporte } from '@/features/academico/reportes/tabla';
import { vistaPreviaDe } from '@/features/academico/reportes/vista-previa';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { fecha } from '@/lib/panel/formato';
import { definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { conConsulta, rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Reportes · Gestión académica' };

const RUTA = rutas.reportes();

/** Solo para los filtros aplicados como fichas: la consulta a Laravel la arma `consultaReporte` (tipo y lote). */
const FILTROS = definirListado({ api: 'academico/reportes', ruta: RUTA, parametros: [...FILTROS_REPORTE, 'page'] as const });

const OPCIONES_REGISTROS: Record<string, string> = { '1': 'Solo eliminadas' };

export default function ReportesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando el reporte" />}>
      <ContenidoReporte searchParams={searchParams} />
    </Suspense>
  );
}

function Cabecera({ acciones }: { acciones?: ReactNode }) {
  return <CabeceraPagina titulo="Reportes" descripcion="Consolidados por tipo, con vista previa y exportación a Excel o PDF." acciones={acciones} />;
}

const volverA = (href: string, texto: string) => (
  <Button variant="outline" asChild>
    <Link href={href}>{texto}</Link>
  </Button>
);

async function ContenidoReporte({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const tipo = tipoDeUrl(parametro(parametros, 'tipo'));
  // Si la sesión caducó, tras entrar se vuelve al mismo reporte con sus filtros.
  const resultado = await consultarPanel<RespuestaReporte>(`academico/reportes${consultaReporte(parametros, true)}`, conConsulta(RUTA, filtrosDeLaPagina(parametros)));
  const rutaTipo = rutaDeTipo(tipo);

  if (resultado.estado === 'prohibido') {
    return (
      <>
        <Cabecera />
        {tipo === 'matriculas' ? (
          <EstadoProhibido volver={rutas.inicio} />
        ) : (
          <EstadoSinResultados
            titulo="Sin permiso para este tipo de reporte"
            texto="Tu rol no tiene acceso al módulo de origen de este reporte."
            accion={volverA(RUTA, 'Ver el reporte de matrículas')}
          />
        )}
      </>
    );
  }
  if (resultado.estado === 'no_encontrado') {
    return (
      <>
        <Cabecera />
        <EstadoSinResultados titulo="Ese lote ya no existe" texto="Los resultados cambiaron desde que se abrió el reporte." accion={volverA(rutaTipo, 'Ver el reporte desde el inicio')} />
      </>
    );
  }
  if (resultado.estado !== 'ok') {
    const desde = parametro(parametros, 'desde');
    const hasta = parametro(parametros, 'hasta');
    const rangoInvertido = desde !== '' && hasta !== '' && hasta < desde;
    return (
      <>
        <Cabecera />
        <EstadoError
          titulo={rangoInvertido ? 'El rango de fechas no es válido' : undefined}
          texto={rangoInvertido ? 'La fecha «hasta» debe ser igual o posterior a la fecha «desde».' : 'Inténtalo de nuevo en unos minutos.'}
          accion={volverA(rutaTipo, 'Limpiar filtros y volver al reporte')}
        />
      </>
    );
  }

  const reporte = interpretarReporte(tipo, resultado.datos);
  const { meta } = reporte;
  const l = FILTROS.leer(parametros);
  const hayFiltros = Object.keys(l.actuales).some((n) => n !== 'tipo');
  const consulta = consultaReporte(parametros, false);
  const opcionesEstado = opcionesEstadoDe(tipo);
  const tiposDisponibles = meta.tipos ?? (Object.keys(TIPOS_REPORTE) as TipoReporte[]);
  const pestanas = (Object.entries(TIPOS_REPORTE) as [TipoReporte, string][])
    .filter(([clave]) => tiposDisponibles.includes(clave))
    .map(([clave, texto]) => ({ id: clave, etiqueta: texto, href: rutaDeTipo(clave) }));

  const curso = (id: string) => meta.cursos?.find((c) => String(c.id) === id);
  const convocatoria = (id: string) => meta.convocatorias?.find((c) => c.identificador === id);
  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    curso_id: (v) => `Curso: ${curso(v)?.nombre ?? `#${v}`}`,
    convocatoria: (v) => `Convocatoria: ${convocatoria(v)?.codigo ?? v}`,
    estado: (v) => `Estado: ${opcionesEstado?.[v] ?? v}`,
    desde: (v) => `${ETIQUETA_FECHA[tipo]} desde ${fecha(v)}`,
    hasta: (v) => `${ETIQUETA_FECHA[tipo]} hasta ${fecha(v)}`,
    eliminados: () => 'Solo eliminadas',
  });

  return (
    <>
      <Cabecera
        acciones={<AccionesReporte filtros={consulta} filtrosLote={consultaReporte(parametros, true)} tipo={tipo} variosLotes={meta.lotes > 1} vistaPrevia={vistaPreviaDe(tipo, reporte)} />}
      />
      <PestanasEnlace etiqueta="Tipo de reporte" pestanas={pestanas} activa={tipo} className="mb-6" />

      <div className="space-y-6">
        <ResumenReporte reporte={reporte} hayFiltros={hayFiltros} />

        {reporte.familia === 'cobranza' ? (
          <Tarjeta className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <p className="text-sm text-muted-foreground">Caja diaria y exportaciones del libro de pagos.</p>
            <BotonExportarPagos filtros={consulta} />
          </Tarjeta>
        ) : null}

        <div>
          <BarraFiltros
            ruta={RUTA}
            rutaLimpiar={rutaTipo}
            aplicados={aplicados}
            ocultos={{ tipo: tipoEnUrl(tipo) }}
            busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador={MARCADOR_BUSQUEDA[tipo]} />}
          >
            {tipo !== 'estudiantes_sin_matricula' ? (
              <SelectorFiltro
                nombre="curso_id"
                etiqueta="Curso"
                valor={l.valor('curso_id')}
                opciones={Object.fromEntries((meta.cursos ?? []).map((c) => [String(c.id), `${c.codigo} · ${c.nombre}`]))}
              />
            ) : null}
            {tipo !== 'estudiantes_sin_matricula' && tipo !== 'ediciones' ? (
              <SelectorFiltro
                nombre="convocatoria"
                etiqueta="Convocatoria"
                valor={l.valor('convocatoria')}
                opciones={Object.fromEntries((meta.convocatorias ?? []).map((c) => [c.identificador, c.nombre ? `${c.codigo} · ${c.nombre}` : c.codigo]))}
              />
            ) : null}
            {opcionesEstado ? <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={opcionesEstado} /> : null}
            <CampoFecha nombre="desde" etiqueta={`${ETIQUETA_FECHA[tipo]} desde`} valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
            <CampoFecha nombre="hasta" etiqueta={`${ETIQUETA_FECHA[tipo]} hasta`} valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
            {tipo === 'matriculas' ? <SelectorFiltro nombre="eliminados" etiqueta="Registros" valor={l.valor('eliminados')} opciones={OPCIONES_REGISTROS} todos="Vigentes" /> : null}
          </BarraFiltros>

          {reporte.filas.length === 0 ? (
            hayFiltros ? (
              <EstadoSinResultados titulo="Ningún registro coincide con los filtros" texto="Prueba con otros criterios o limpia los filtros." accion={volverA(rutaTipo, 'Limpiar filtros')} />
            ) : (
              <EstadoVacio titulo="Todavía no hay datos para este reporte" />
            )
          ) : (
            <TablaReporte
              tipo={tipo}
              reporte={reporte}
              pie={
                <Paginacion
                  meta={{ pagina: meta.lote, por_pagina: meta.tamano_lote, total: meta.total, paginas: meta.lotes, orden: '', filtros: meta.filtros }}
                  ruta={RUTA}
                  parametros={l.actuales}
                  unidad="Lote"
                />
              }
            />
          )}
        </div>
      </div>
    </>
  );
}
