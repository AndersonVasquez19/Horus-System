import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoFecha, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { Tarjeta } from '@/components/panel/seccion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BotonMarcarLeida, BotonMarcarTodas, EnlaceNotificacion } from '@/features/notificaciones/acciones';
import type { Notificacion } from '@/features/notificaciones/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { estado } from '@/lib/panel/estados';
import { fecha, plural } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Notificaciones' };

const RUTA = rutas.notificaciones;

const LISTADO = definirListado({
  api: 'compartido/notificaciones',
  ruta: RUTA,
  parametros: ['estado', 'tipo', 'desde', 'hasta', 'per_page', 'page'] as const,
});

const PESTANAS = [
  { id: 'todas', etiqueta: 'Todas', valores: {} },
  { id: 'no_leidas', etiqueta: 'Sin leer', valores: { estado: 'no_leidas' } },
  { id: 'leidas', etiqueta: 'Leídas', valores: { estado: 'leidas' } },
] as const;

type Meta = MetaListado & { pendientes: number; tipos?: { clave: string; etiqueta: string }[] };

export default function NotificacionesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense
      fallback={
        <>
          <Cabecera />
          <Skeleton className="h-96 rounded-card" aria-label="Cargando notificaciones" />
        </>
      }
    >
      <Bandeja searchParams={searchParams} />
    </Suspense>
  );
}

function Cabecera({ pendientes }: { pendientes?: number }) {
  return (
    <CabeceraPagina
      titulo="Notificaciones"
      descripcion="Avisos internos dirigidos a ti y avisos generales del equipo."
      meta={pendientes === undefined ? undefined : <span aria-live="polite">{pendientes === 0 ? 'No tienes avisos sin leer.' : `${plural(pendientes, 'aviso sin leer', 'avisos sin leer')}.`}</span>}
      acciones={pendientes ? <BotonMarcarTodas pendientes={pendientes} /> : undefined}
    />
  );
}

async function Bandeja({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: Notificacion[]; meta: Meta }>(l.rutaApi, l.rutaPagina);

  if (resultado.estado === 'prohibido') return <><Cabecera /><EstadoProhibido volver={rutas.inicio} /></>;
  if (resultado.estado !== 'ok') return <><Cabecera /><EstadoError texto="Inténtalo de nuevo en unos minutos." /></>;

  const { data: notificaciones, meta } = resultado.datos;
  const tipos = Object.fromEntries((meta.tipos ?? []).map((t) => [t.clave, t.etiqueta]));

  const vista = PESTANAS.find((p) => p.id === l.valor('estado'))?.id ?? 'todas';
  const sinVista = Object.fromEntries(Object.entries(l.actuales).filter(([n]) => n !== 'estado'));
  const pestanas = PESTANAS.map((p) => {
    const qs = new URLSearchParams({ ...sinVista, ...p.valores }).toString();
    return { id: p.id, etiqueta: p.etiqueta, href: qs ? `${RUTA}?${qs}` : RUTA };
  });
  const aplicados = l.aplicados({
    tipo: (v) => `Tipo: ${tipos[v] ?? v}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });
  const rutaLimpia = vista === 'todas' ? RUTA : `${RUTA}?estado=${vista}`;

  return (
    <>
      <Cabecera pendientes={meta.pendientes} />
      <PestanasEnlace etiqueta="Vistas de notificaciones" pestanas={pestanas} activa={vista} className="mb-4" />
      <BarraFiltros ruta={RUTA} rutaLimpiar={rutaLimpia} aplicados={aplicados} ocultos={{ estado: l.valor('estado') }}>
        <SelectorFiltro nombre="tipo" etiqueta="Tipo de aviso" valor={l.valor('tipo')} opciones={tipos} />
        <CampoFecha nombre="desde" etiqueta="Desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
        <CampoFecha nombre="hasta" etiqueta="Hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
        <SelectorPorPagina valor={l.valor('per_page')} />
      </BarraFiltros>

      {notificaciones.length === 0 ? (
        aplicados.length > 0 ? (
          <EstadoSinResultados
            titulo="Ningún aviso coincide con los filtros"
            texto="Prueba con otros criterios o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={rutaLimpia}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio
            titulo={vista === 'no_leidas' ? 'Estás al día' : 'No tienes notificaciones'}
            texto={vista === 'no_leidas' ? 'No quedan avisos sin leer.' : 'Cuando haya avisos para ti aparecerán aquí.'}
          />
        )
      ) : (
        <>
          <Tarjeta className="overflow-hidden">
            <ul className="divide-y divide-border">
              {notificaciones.map((n) => (
                <FilaNotificacion key={n.id} notificacion={n} />
              ))}
            </ul>
          </Tarjeta>
          <Paginacion suelta meta={meta} ruta={RUTA} parametros={l.actuales} />
        </>
      )}
    </>
  );
}

function FilaNotificacion({ notificacion: n }: { notificacion: Notificacion }) {
  return (
    <li className={cn('flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4', !n.leida && 'bg-muted/40')}>
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.leida ? 'bg-transparent' : 'bg-primary')} aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-64 space-y-1">
        <p className={cn('flex flex-wrap items-center gap-2 text-sm', n.leida ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
          {n.leida ? null : <span className="sr-only">Sin leer: </span>}
          {n.titulo}
          {n.tipo_etiqueta && n.tipo ? <EtiquetaTono tono={estado('notificacion', n.tipo).tono} texto={n.tipo_etiqueta} /> : null}
        </p>
        {n.mensaje ? <p className="text-sm text-muted-foreground">{n.mensaje}</p> : null}
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          <span className="tabular">{n.fecha_local ?? '—'}</span>
          {n.vinculo ? <EnlaceNotificacion id={n.id} href={n.vinculo} texto={n.enlace_texto || 'Abrir'} leida={n.leida} /> : null}
        </p>
      </div>
      {n.leida ? null : <BotonMarcarLeida id={n.id} titulo={n.titulo} />}
    </li>
  );
}
