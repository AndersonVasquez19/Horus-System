import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { BarraFiltros, CampoBusqueda, CampoFecha, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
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
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { opcionesEstado } from '@/lib/panel/estados';
import { fecha, hoyLima, plural } from '@/lib/panel/formato';
import { definirListado, parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { RECLAMACION_DIAS_POR_VENCER } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: RECLAMACIONES_EN_PANEL ? 'Libro de reclamaciones' : 'Mensajes de contacto' };

const RUTA = rutas.reclamaciones.listado();

const LISTADO = definirListado({
  api: 'compartido/reclamaciones',
  ruta: RUTA,
  parametros: ['busqueda', 'tipo', 'estado', 'canal', 'responsable', 'plazo', 'desde', 'hasta', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-recibida',
});

const CANALES: Record<string, string> = { web: 'Libro web', respaldo: 'Hoja de respaldo' };
const PLAZOS: Record<string, string> = { vencidas: 'Vencidas', vencen_hoy: 'Vencen hoy', por_vencer: 'Por vencer' };

interface MetaBandeja extends MetaListado {
  metricas: { total: number; quejas: number; reclamos: number; abiertos: number };
  plazos?: { vencidas: number; vencen_hoy: number; por_vencer: number };
  responsables?: { id: number; name: string }[];
  codigo_libro?: string;
}

const esqueleto = (etiqueta: string) => <Skeleton className="h-96 rounded-card" aria-label={etiqueta} />;

export default function ReclamacionesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  if (!RECLAMACIONES_EN_PANEL) {
    return (
      <>
        <CabeceraPagina titulo="Mensajes de contacto" descripcion="Mensajes enviados desde «Contáctanos». Contienen datos personales: úsalos solo para responder a la persona." />
        <Suspense fallback={esqueleto('Cargando los mensajes')}>
          <SoloMensajes searchParams={searchParams} />
        </Suspense>
      </>
    );
  }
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
      descripcion="Quejas y reclamos (D.S. N.º 011-2011-PCM) y mensajes de «Contáctanos»."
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

async function SoloMensajes({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return <MensajesContacto parametros={await searchParams} conVista={false} />;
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
      className="mb-4"
      pestanas={[
        { id: 'libro', etiqueta: 'Reclamaciones', href: RUTA },
        { id: 'mensajes', etiqueta: sinAtender > 0 ? `Mensajes de contacto (${sinAtender} sin atender)` : 'Mensajes de contacto', href: rutas.reclamaciones.listado({ vista: 'mensajes' }) },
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
  const plazos = meta.plazos ?? { vencidas: 0, vencen_hoy: 0, por_vencer: 0 };
  const responsables = meta.responsables ?? [];
  const opcionesResponsable: Record<string, string> = { mio: 'Mis casos', sin_asignar: 'Sin asignar', ...Object.fromEntries(responsables.map((r) => [String(r.id), r.name])) };
  const estados = opcionesEstado('reclamacion');
  const tipos = opcionesEstado('reclamacionTipo');
  /** Cada cifra filtra el libro (conservando los demás filtros). */
  const filtrarPor = (cambio: Record<string, string>) => rutas.reclamaciones.listado({ ...l.actuales, ...cambio });

  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    tipo: (v) => `Tipo: ${tipos[v] ?? v}`,
    estado: (v) => `Estado: ${estados[v] ?? v}`,
    canal: (v) => `Canal: ${CANALES[v] ?? v}`,
    responsable: (v) => `Responsable: ${opcionesResponsable[v] ?? v}`,
    plazo: (v) => `Plazo: ${PLAZOS[v] ?? v}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });

  return (
    <>
      <Cabecera codigoLibro={meta.codigo_libro} />
      {pestanas}

      <section aria-label="Cifras del libro" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <TarjetaKpi
          etiqueta="Abiertas"
          valor={String(meta.metricas.abiertos)}
          detalle={`De ${meta.metricas.total}: ${plural(meta.metricas.reclamos, 'reclamo')} y ${plural(meta.metricas.quejas, 'queja')}.`}
          href={filtrarPor({ estado: 'abierto' })}
        />
        <TarjetaKpi etiqueta="Vencidas" valor={String(plazos.vencidas)} detalle="Fuera del plazo legal." href={filtrarPor({ plazo: 'vencidas' })} />
        <TarjetaKpi etiqueta="Vencen hoy" valor={String(plazos.vencen_hoy)} detalle="Responder hoy." href={filtrarPor({ plazo: 'vencen_hoy' })} />
        <TarjetaKpi etiqueta="Por vencer" valor={String(plazos.por_vencer)} detalle={`En ${RECLAMACION_DIAS_POR_VENCER} días o menos.`} href={filtrarPor({ plazo: 'por_vencer' })} />
      </section>

      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="N.º de hoja o consumidor" etiqueta="Buscar reclamación" />}
        acciones={<BotonExportarListado ruta="compartido/reclamaciones/exportar" rutaPdf="compartido/reclamaciones/pdf" filtros={l.consultaExportacion} permiso="reclamaciones.ver" />}
      >
        <SelectorFiltro nombre="tipo" etiqueta="Tipo" valor={l.valor('tipo')} opciones={tipos} />
        <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={estados} />
        <SelectorFiltro nombre="canal" etiqueta="Canal" valor={l.valor('canal')} opciones={CANALES} />
        <SelectorFiltro nombre="responsable" etiqueta="Responsable" valor={l.valor('responsable')} opciones={opcionesResponsable} />
        <SelectorFiltro nombre="plazo" etiqueta="Plazo" valor={l.valor('plazo')} opciones={PLAZOS} />
        <CampoFecha nombre="desde" etiqueta="Recibida desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
        <CampoFecha nombre="hasta" etiqueta="Recibida hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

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
          <EstadoVacio titulo="Todavía no hay reclamaciones" texto="Las quejas y reclamos del libro virtual aparecerán aquí." />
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
