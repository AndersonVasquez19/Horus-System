import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { BarraFiltros, CampoBusqueda, CampoFecha, RangoFechas, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ReclamacionFila } from '@/features/notificaciones/tipos';
import { MensajesContacto } from '@/features/reclamaciones/mensajes';
import { TablaReclamaciones } from '@/features/reclamaciones/tabla';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { opcionesEstado } from '@/lib/panel/estados';
import { fecha, hoyLima, numero, plural } from '@/lib/panel/formato';
import { definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Libro de reclamaciones' };

const RUTA = rutas.reclamaciones.listado();

const LISTADO = definirListado({
  api: 'compartido/reclamaciones',
  ruta: RUTA,
  parametros: ['busqueda', 'tipo', 'estado', 'responsable', 'plazo', 'desde', 'hasta', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-recibida',
});

const PLAZOS: Record<string, string> = { vencidas: 'Vencidas', vencen_hoy: 'Vencen hoy', por_vencer: 'Por vencer' };

interface MetaBandeja extends MetaListado {
  metricas: { total: number; quejas: number; reclamos: number; abiertos: number };
  plazos?: { vencidas: number; vencen_hoy: number; por_vencer: number };
  responsables?: { id: number; name: string }[];
  codigo_libro?: string;
}

const esqueleto = (etiqueta: string) => <Skeleton className="h-96 rounded-card" aria-label={etiqueta} />;

export default function ReclamacionesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense
      fallback={
        <>
          <Cabecera />
          {esqueleto('Cargando las reclamaciones')}
        </>
      }
    >
      <Bandeja searchParams={searchParams} />
    </Suspense>
  );
}

function Cabecera({ codigoLibro, acciones }: { codigoLibro?: string; acciones?: ReactNode }) {
  return (
    <CabeceraPagina
      titulo="Libro de reclamaciones"
      descripcion="Atención de quejas y reclamos (D.S. N.º 011-2011-PCM) y mensajes de «Contáctanos»."
      meta={
        codigoLibro ? (
          <span>
            Libro virtual <span className="font-panel-mono text-foreground">{codigoLibro}</span>
          </span>
        ) : undefined
      }
      acciones={acciones}
    />
  );
}

function ResumenReclamaciones({ metricas, plazos, sinAtender }: { metricas: MetaBandeja['metricas']; plazos?: MetaBandeja['plazos']; sinAtender: number }) {
  const vencidas = plazos?.vencidas ?? 0;
  const hoy = plazos?.vencen_hoy ?? 0;
  const porVencer = plazos?.por_vencer ?? 0;
  const urgentes = vencidas + hoy + porVencer;
  const destinoPlazo =
    vencidas > 0
      ? rutas.reclamaciones.listado({ plazo: 'vencidas' })
      : hoy > 0
        ? rutas.reclamaciones.listado({ plazo: 'vencen_hoy' })
        : porVencer > 0
          ? rutas.reclamaciones.listado({ plazo: 'por_vencer' })
          : undefined;
  const detallePlazo =
    urgentes === 0
      ? 'Ningún plazo próximo a vencer.'
      : [vencidas > 0 && plural(vencidas, 'vencida'), hoy > 0 && `${numero(hoy)} vencen hoy`, porVencer > 0 && `${numero(porVencer)} por vencer`]
          .filter(Boolean)
          .join(' · ');

  return (
    <section aria-label="Resumen de reclamaciones" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      <TarjetaKpi
        etiqueta="Casos abiertos"
        valor={numero(metricas.abiertos)}
        detalle={`${plural(metricas.total, 'hoja registrada', 'hojas registradas')} en total.`}
        href={metricas.abiertos > 0 ? rutas.reclamaciones.listado({ estado: 'abierto' }) : undefined}
      />
      <TarjetaKpi etiqueta="Plazos por atender" valor={numero(urgentes)} detalle={detallePlazo} href={destinoPlazo} />
      <TarjetaKpi
        etiqueta="Reclamos y quejas"
        valor={numero(metricas.reclamos + metricas.quejas)}
        detalle={`${plural(metricas.reclamos, 'reclamo')} · ${plural(metricas.quejas, 'queja')}`}
      />
      <TarjetaKpi
        etiqueta="Mensajes de contacto"
        valor={numero(sinAtender)}
        detalle={sinAtender > 0 ? 'Pendientes de atención.' : 'Todos atendidos.'}
        href={rutas.reclamaciones.listado({ vista: 'mensajes' })}
      />
    </section>
  );
}

async function Bandeja({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const vista = parametro(parametros, 'vista') === 'mensajes' ? 'mensajes' : 'libro';
  const l = LISTADO.leer(parametros);
  const [nuevos, resultado] = await Promise.all([
    consultarPanel<{ meta: { nuevos?: number } }>('compartido/reclamaciones-mensajes?estado=nuevo&per_page=1', rutas.reclamaciones.listado({ vista: 'mensajes' })),
    vista === 'libro' ? consultarPanel<{ data: ReclamacionFila[]; meta: MetaBandeja }>(l.rutaApi, l.rutaPagina) : Promise.resolve(null),
  ]);
  const sinAtender = nuevos.estado === 'ok' ? (nuevos.datos.meta.nuevos ?? 0) : 0;

  const pestanas = (
    <PestanasEnlace
      etiqueta="Vistas del libro"
      activa={vista}
      className="mb-6"
      pestanas={[
        { id: 'libro', etiqueta: 'Reclamaciones', href: RUTA },
        { id: 'mensajes', etiqueta: 'Mensajes de contacto', cantidad: sinAtender > 0 ? sinAtender : undefined, href: rutas.reclamaciones.listado({ vista: 'mensajes' }) },
      ]}
    />
  );

  if (vista === 'mensajes' || resultado === null) {
    return (
      <>
        <Cabecera />
        {pestanas}
        <MensajesContacto parametros={parametros} conVista />
      </>
    );
  }

  if (resultado.estado === 'prohibido') return <><Cabecera />{pestanas}<EstadoProhibido volver={rutas.inicio} /></>;
  if (resultado.estado !== 'ok') return <><Cabecera />{pestanas}<EstadoError texto="Inténtalo de nuevo en unos minutos." /></>;

  const { data: filas, meta } = resultado.datos;
  const responsables = meta.responsables ?? [];
  const opcionesResponsable: Record<string, string> = { mio: 'Mis casos', sin_asignar: 'Sin asignar', ...Object.fromEntries(responsables.map((r) => [String(r.id), r.name])) };
  const estados = opcionesEstado('reclamacion');
  const tipos = opcionesEstado('reclamacionTipo');

  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    tipo: (v) => `Tipo: ${tipos[v] ?? v}`,
    estado: (v) => `Estado: ${estados[v] ?? v}`,
    responsable: (v) => `Responsable: ${opcionesResponsable[v] ?? v}`,
    plazo: (v) => `Plazo: ${PLAZOS[v] ?? v}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });

  const mostrarFiltros = filas.length > 0 || l.hayFiltros;

  return (
    <>
      <Cabecera codigoLibro={meta.codigo_libro} />
      {pestanas}

      <ResumenReclamaciones metricas={meta.metricas} plazos={meta.plazos} sinAtender={sinAtender} />

      {mostrarFiltros ? (
        <BarraFiltros
          ruta={RUTA}
          aplicados={aplicados}
          busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="N.º de hoja o consumidor" etiqueta="Buscar reclamación" />}
          acciones={<BotonExportarListado ruta="compartido/reclamaciones/exportar" rutaPdf="compartido/reclamaciones/pdf" filtros={l.consultaExportacion} permiso="reclamaciones.ver" />}
          opcionesVista={<SelectorPorPagina valor={l.valor('per_page')} />}
        >
          <SelectorFiltro nombre="tipo" etiqueta="Tipo" valor={l.valor('tipo')} opciones={tipos} />
          <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={estados} />
          <SelectorFiltro nombre="responsable" etiqueta="Responsable" valor={l.valor('responsable')} opciones={opcionesResponsable} />
          <SelectorFiltro nombre="plazo" etiqueta="Plazo" valor={l.valor('plazo')} opciones={PLAZOS} />
          <RangoFechas>
            <CampoFecha nombre="desde" etiqueta="Recibida desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
            <CampoFecha nombre="hasta" etiqueta="Recibida hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
          </RangoFechas>
        </BarraFiltros>
      ) : null}

      {filas.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ninguna reclamación coincide con los filtros"
            texto="Prueba con otros criterios o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio
            titulo="Todavía no hay reclamaciones registradas"
            texto="Cuando ingresen quejas o reclamos desde la web, aquí podrás asignar responsables, vigilar el plazo legal, emitir la respuesta formal y descargar la hoja PDF."
            accion={
              sinAtender > 0 ? (
                <Button variant="outline" asChild>
                  <Link href={rutas.reclamaciones.listado({ vista: 'mensajes' })}>
                    Ver mensajes de contacto ({numero(sinAtender)})
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <TablaReclamaciones
          filas={filas}
          total={meta.total}
          hoy={hoyLima()}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          responsables={responsables}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} />}
        />
      )}
    </>
  );
}
