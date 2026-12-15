import { Lock } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { LineaTiempo } from '@/components/panel/linea-tiempo';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { Tarjeta } from '@/components/panel/seccion';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AccionesAprobacion } from '@/features/aprobaciones/acciones';
import { ETIQUETAS_AUTORIDAD, ETIQUETAS_TIPO_APROBACION_LISTADO } from '@/features/aprobaciones/etiquetas';
import { rutaDeReferencia } from '@/features/aprobaciones/referencia';
import type { AprobacionFila, EventoAprobacion } from '@/features/notificaciones/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { opcionesEstado, type Tono } from '@/lib/panel/estados';
import { plural } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Aprobaciones internas' };

const RUTA = rutas.aprobaciones();

const LISTADO = definirListado({
  api: 'compartido/aprobaciones',
  ruta: RUTA,
  parametros: ['busqueda', 'estado', 'tipo', 'alcance', 'per_page', 'page'] as const,
});

const ALCANCES = [
  { id: 'para_mi', etiqueta: 'Para mí' },
  { id: 'mias', etiqueta: 'Mías' },
  { id: 'todas', etiqueta: 'Todas' },
] as const;

const TONO_TIPO: Record<string, Tono> = { compra: 'info', operativo: 'progreso' };

const EVENTOS: Record<string, { titulo: string; tono: Tono }> = {
  aprobacion_creada: { titulo: 'Solicitud registrada', tono: 'neutro' },
  aprobacion_actualizada: { titulo: 'Datos actualizados', tono: 'neutro' },
  aprobacion_aprobada: { titulo: 'Aprobada', tono: 'exito' },
  aprobacion_rechazada: { titulo: 'Rechazada', tono: 'peligro' },
  aprobacion_reabierta: { titulo: 'Reabierta', tono: 'aviso' },
  aprobacion_eliminada: { titulo: 'Eliminada', tono: 'peligro' },
};

export default function AprobacionesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina
        titulo="Aprobaciones internas"
        descripcion="Solicitudes que genera el sistema, como la anulación de un pago. Cada tipo lo resuelve su autoridad; nadie decide sobre su propia solicitud."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando las aprobaciones" />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Lista({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  // Sin alcance, la bandeja abre en «Para mí»: lo que espera tu decisión.
  if (!parametros.alcance) redirect(rutas.aprobaciones({ alcance: 'para_mi' }));
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: AprobacionFila[]; meta: MetaListado }>(l.rutaApi, l.rutaPagina);

  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { data: filas, meta } = resultado.datos;
  const alcance = ALCANCES.find((a) => a.id === l.valor('alcance'))?.id ?? 'para_mi';
  const sinAlcance = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'alcance'));
  const pestanas = ALCANCES.map((a) => ({ id: a.id, etiqueta: a.etiqueta, href: rutas.aprobaciones({ ...sinAlcance, alcance: a.id }) }));
  const rutaLimpia = rutas.aprobaciones({ alcance });
  const estados = opcionesEstado('aprobacion');
  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    estado: (v) => `Estado: ${estados[v] ?? v}`,
    tipo: (v) => `Tipo: ${ETIQUETAS_TIPO_APROBACION_LISTADO[v] ?? v}`,
  });

  return (
    <>
      <PestanasEnlace etiqueta="Alcance de solicitudes" pestanas={pestanas} activa={alcance} className="mb-4" />
      <BarraFiltros
        ruta={RUTA}
        rutaLimpiar={rutaLimpia}
        aplicados={aplicados}
        ocultos={{ alcance: l.valor('alcance') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Título, descripción o referencia" etiqueta="Buscar solicitud" />}
        acciones={<BotonExportarListado ruta="compartido/aprobaciones/exportar" filtros={l.consultaExportacion} permiso="aprobaciones.ver" />}
        opcionesVista={<SelectorPorPagina valor={l.valor('per_page')} />}
      >
        <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={estados} />
        <SelectorFiltro nombre="tipo" etiqueta="Tipo" valor={l.valor('tipo')} opciones={ETIQUETAS_TIPO_APROBACION_LISTADO} />
      </BarraFiltros>

      {filas.length === 0 ? (
        aplicados.length > 0 ? (
          <EstadoSinResultados
            titulo="Ninguna solicitud coincide con los filtros"
            texto="Prueba con otros criterios o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={rutaLimpia}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio
            titulo={alcance === 'para_mi' ? 'Nada espera tu decisión' : alcance === 'mias' ? 'No has registrado solicitudes' : 'Todavía no hay solicitudes'}
            texto="Las solicitudes de aprobación aparecerán aquí."
          />
        )
      ) : (
        <>
          <ul className="space-y-3" aria-label={`Solicitudes (${meta.total})`}>
            {filas.map((fila) => (
              <li key={fila.id}>
                <TarjetaSolicitud fila={fila} />
              </li>
            ))}
          </ul>
          <Paginacion suelta meta={meta} ruta={RUTA} parametros={l.actuales} />
        </>
      )}
    </>
  );
}

function TarjetaSolicitud({ fila }: { fila: AprobacionFila }) {
  const autoridad = fila.rol_autorizado === null ? 'Sin autoridad asignada' : (ETIQUETAS_AUTORIDAD[fila.rol_autorizado] ?? fila.rol_autorizado);
  const pendiente = fila.estado === 'pendiente';
  const destino = fila.referencia ? rutaDeReferencia(fila.referencia) : null;
  const rechazada = fila.estado === 'rechazado';

  const datos: [string, string][] = [
    ['Solicitante', fila.solicitante?.nombre ?? 'Sin registrar'],
    ['Autoridad', autoridad],
    ['Decidido por', fila.aprobador?.nombre ?? (pendiente ? 'Pendiente de decisión' : 'Sin registrar')],
    ['Actualizada', fila.actualizada_local],
  ];

  return (
    <Tarjeta className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <EtiquetaTono tono={TONO_TIPO[fila.tipo] ?? 'neutro'} texto={ETIQUETAS_TIPO_APROBACION_LISTADO[fila.tipo] ?? fila.tipo} />
            {fila.referencia ? (
              destino ? (
                <Link href={destino} className="font-panel-mono font-medium text-primary underline-offset-2 hover:underline">
                  {fila.referencia}
                </Link>
              ) : (
                <span className="font-panel-mono">{fila.referencia}</span>
              )
            ) : null}
            <span>Creada el {fila.creada_local}</span>
          </p>
          <h2 className="mt-2 text-base font-semibold break-words text-foreground">{fila.titulo}</h2>
        </div>
        <EtiquetaEstado dominio="aprobacion" valor={fila.estado} />
      </div>

      <p className="mt-2 text-sm break-words text-muted-foreground">{fila.descripcion || 'Sin descripción adicional.'}</p>
      {fila.comentario ? (
        <p className={rechazada ? 'mt-3 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-sm break-words text-danger-fg' : 'mt-2 text-sm break-words text-muted-foreground'}>
          <span className="font-medium">{rechazada ? 'Motivo de rechazo: ' : 'Comentario: '}</span>
          {fila.comentario}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-sm lg:grid-cols-4">
        {datos.map(([termino, valor]) => (
          <div key={termino} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{termino}</dt>
            <dd className="mt-0.5 font-medium break-words text-foreground">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border pt-4">
        <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">
          {pendiente && fila.es_propia ? (
            <span className="inline-flex items-center gap-1.5 text-warning-fg">
              <Lock className="size-3.5" aria-hidden="true" />
              Tu solicitud espera la decisión de {fila.rol_autorizado === null ? 'la autoridad competente' : autoridad}.
            </span>
          ) : pendiente && !fila.puede_resolver ? (
            fila.rol_autorizado === null ? 'Tipo sin autoridad asignada: nadie puede resolverla hasta que se reclasifique.' : `Resolución reservada a ${autoridad}.`
          ) : !pendiente ? (
            'Decisión registrada.'
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AccionesAprobacion fila={fila} />
        </div>
      </div>

      {fila.historial.length > 0 ? <Historial eventos={fila.historial} /> : null}
    </Tarjeta>
  );
}

function Historial({ eventos }: { eventos: readonly EventoAprobacion[] }) {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer rounded-sm text-sm font-medium text-primary select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        Historial de decisiones ({plural(eventos.length, 'evento')})
      </summary>
      <div className="mt-3">
        <LineaTiempo
          etiqueta="Historial de decisiones"
          eventos={eventos.map((e, i) => {
            const evento = EVENTOS[e.accion] ?? { titulo: e.accion, tono: 'neutro' as const };
            const cambio = e.estado_anterior && e.estado_nuevo && e.estado_anterior !== e.estado_nuevo ? ` (${e.estado_anterior} → ${e.estado_nuevo})` : '';
            return {
              id: `${e.fecha_local}-${i}`,
              titulo: `${evento.titulo}${cambio}`,
              tono: evento.tono,
              cuando: e.fecha_local,
              autor: `Por ${e.usuario ?? 'usuario eliminado'}`,
              detalle: e.motivo ? `Motivo: «${e.motivo}»` : e.comentario ? `Comentario: «${e.comentario}»` : undefined,
            };
          })}
        />
      </div>
    </details>
  );
}
