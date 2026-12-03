import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Suspense } from 'react';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/shared/ui/estados';
import { CampoBusqueda, CampoFecha, FiltrosListado, SelectorFiltro, SelectorPorPagina, parametro } from '@/components/shared/ui/filtros-listado';
import { type ColorInsignia } from '@/components/shared/ui/insignia';
import { Paginacion, type MetaListado } from '@/components/shared/ui/paginacion';
import { EsqueletoListado } from '@/components/shared/ui/tabla';
import type { TonoUi } from '@/components/shared/ui/boton';
import type { ReclamacionFila } from '@/features/notificaciones/tipos';
import { consulta, consultarPanel } from '@/lib/panel/api-servidor';
import { hoyLima } from '@/lib/panel/formato';
import { MensajesContacto } from './pagina-mensajes-contacto';
import { TablaReclamaciones } from './tabla-reclamaciones';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';

type Parametros = Record<string, string | string[] | undefined>;

const PARAMETROS = ['busqueda', 'tipo', 'estado', 'canal', 'responsable', 'plazo', 'desde', 'hasta', 'sort', 'page', 'per_page'] as const;
const CANALES_RECLAMACION = { web: 'Libro web', respaldo: 'Hoja de respaldo' };
const PLAZOS_RECLAMACION = { vencidas: 'Vencidas', vencen_hoy: 'Vencen hoy', por_vencer: 'Por vencer' };

export const ESTADOS_RECLAMACION: Record<string, { texto: string; color: ColorInsignia }> = {
  abierto: { texto: 'Abierto', color: 'ambar' },
  respondido: { texto: 'Respondido', color: 'verde' },
  concluido_por_acuerdo: { texto: 'Concluido por acuerdo', color: 'azul' },
};

interface MetaBandeja extends MetaListado {
  metricas: { total: number; quejas: number; reclamos: number; abiertos: number };
  plazos?: { vencidas: number; vencen_hoy: number; por_vencer: number };
  responsables?: { id: number; name: string }[];
  codigo_libro?: string;
}

function urlCombinada(ruta: string, actuales: Record<string, string>, cambios: Record<string, string | null>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(actuales)) {
    if (k !== 'page' && v !== '') params.set(k, v);
  }
  for (const [k, v] of Object.entries(cambios)) {
    if (v === null || v === '') params.delete(k);
    else params.set(k, v);
  }
  const q = params.toString();
  return q ? `${ruta}?${q}` : ruta;
}

/** Bandeja del Libro de Reclamaciones. La monta cada panel bajo `/admin/<panel>/reclamaciones`. */
export function PaginaReclamaciones({ tono, searchParams }: { tono: TonoUi; searchParams: Promise<Parametros> }) {
  if (!RECLAMACIONES_EN_PANEL) {
    return (
      <>
        <EncabezadoPagina
          titulo="Mensajes de contacto"
          descripcion="Mensajes enviados desde «Contáctanos». Contienen datos personales: úsalos solo para responder a la persona."
          migas={[{ etiqueta: 'Inicio', href: `/admin/${tono}` }, { etiqueta: 'Mensajes de contacto' }]}
        />
        <Suspense fallback={<EsqueletoListado etiqueta="Cargando los mensajes" />}>
          <SoloMensajes tono={tono} searchParams={searchParams} />
        </Suspense>
      </>
    );
  }
  return (
    <>
      <EncabezadoPagina
        titulo="Libro de reclamaciones"
        descripcion="Bandeja de atención de quejas y reclamos (D.S. N.º 011-2011-PCM) y mensajes de «Contáctanos»."
        migas={[{ etiqueta: 'Inicio', href: `/admin/${tono}` }, { etiqueta: 'Reclamaciones' }]}
        acciones={
          <span className="inline-flex items-center gap-2 rounded-lg border border-panel-border bg-panel-surface px-3 py-2 text-xs font-medium text-panel-text shadow-sm">
            <BookOpen className="h-4 w-4 text-academico-700" aria-hidden="true" />
            <span>Libro Virtual · <strong className="font-mono">LRV-HORUS-2026-001</strong></span>
          </span>
        }
      />
      <Suspense fallback={<EsqueletoListado etiqueta="Cargando las reclamaciones" />}>
        <Bandeja tono={tono} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SoloMensajes({ tono, searchParams }: { tono: TonoUi; searchParams: Promise<Parametros> }) {
  return <MensajesContacto tono={tono} parametros={await searchParams} />;
}

async function Bandeja({ tono, searchParams }: { tono: TonoUi; searchParams: Promise<Parametros> }) {
  const ruta = `/admin/${tono}/reclamaciones`;
  const parametros = await searchParams;
  const vista = parametro(parametros, 'vista') === 'mensajes' ? 'mensajes' : 'reclamaciones';
  const nuevos = await consultarPanel<{ meta: { nuevos?: number } }>('compartido/reclamaciones-mensajes?estado=nuevo&per_page=1', `${ruta}?vista=mensajes`);
  const pendientes = nuevos.estado === 'ok' ? (nuevos.datos.meta.nuevos ?? 0) : 0;
  const pestanas = (
    <nav aria-label="Vistas" className="inline-flex flex-wrap gap-1 rounded-xl border border-panel-border bg-panel-surface p-1 shadow-sm">
      {([['reclamaciones', 'Libro de reclamaciones', ruta], ['mensajes', pendientes > 0 ? `Mensajes de contacto (${pendientes} nuevos)` : 'Mensajes de contacto', `${ruta}?vista=mensajes`]] as const).map(([clave, texto, href]) => (
        <Link
          key={clave}
          href={href}
          aria-current={vista === clave ? 'page' : undefined}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            vista === clave ? 'bg-academico-700 text-white' : 'text-panel-muted hover:bg-panel-bg hover:text-panel-text'
          }`}
        >
          {texto}
        </Link>
      ))}
    </nav>
  );
  if (vista === 'mensajes') {
    return (
      <div className="space-y-4">
        {pestanas}
        <MensajesContacto tono={tono} parametros={parametros} />
      </div>
    );
  }
  const cadena = consulta(parametros, PARAMETROS);
  const resultado = await consultarPanel<{ data: ReclamacionFila[]; meta: MetaBandeja }>(`compartido/reclamaciones${cadena}`, `${ruta}${cadena}`);

  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={`/admin/${tono}`} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { data: filas, meta } = resultado.datos;
  const sort = parametro(parametros, 'sort');
  const actuales = Object.fromEntries(
    PARAMETROS.filter((nombre) => nombre !== 'page' && parametro(parametros, nombre) !== '').map((nombre) => [nombre, parametro(parametros, nombre)]),
  );
  const actualesOrden = Object.fromEntries(Object.entries(actuales).filter(([clave]) => clave !== 'sort'));
  const hayFiltros = Object.keys(meta.filtros).length > 0;
  const opcionesResponsable: Record<string, string> = {
    mio: 'Mis casos',
    sin_asignar: 'Sin asignar',
    ...Object.fromEntries((meta.responsables ?? []).map((r) => [String(r.id), r.name])),
  };
  const hoy = hoyLima();
  const plazos = meta.plazos ?? { vencidas: 0, vencen_hoy: 0, por_vencer: 0 };
  const urgentes = plazos.vencidas + plazos.vencen_hoy;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {pestanas}
        <BotonExportarListado
          ruta="compartido/reclamaciones/exportar"
          rutaPdf="compartido/reclamaciones/pdf"
          filtros={consulta(parametros, ['busqueda', 'tipo', 'estado', 'canal', 'responsable', 'plazo', 'desde', 'hasta', 'sort'])}
          permiso="reclamaciones.ver"
        />
      </div>

      {/* KPIs combinables como filtros directos */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href={urlCombinada(ruta, actuales, { estado: parametro(parametros, 'estado') === 'abierto' ? null : 'abierto' })}
          className={`rounded-xl border p-4 shadow-sm transition ${parametro(parametros, 'estado') === 'abierto' ? 'border-academico-700 bg-academico-50/50' : 'border-panel-border bg-panel-surface hover:bg-panel-bg'}`}
        >
          <p className="text-xs text-panel-muted">Abiertas</p>
          <p className="font-heading text-2xl font-semibold text-panel-text">{meta.metricas.abiertos}</p>
          <p className="mt-0.5 text-[11px] text-panel-muted">De {meta.metricas.total} totales ({meta.metricas.reclamos} reclamos · {meta.metricas.quejas} quejas)</p>
        </Link>

        <Link
          href={urlCombinada(ruta, actuales, { plazo: parametro(parametros, 'plazo') === 'vencidas' ? null : 'vencidas' })}
          className={`rounded-xl border p-4 shadow-sm transition ${parametro(parametros, 'plazo') === 'vencidas' ? 'border-red-500 bg-red-50/70' : 'border-panel-border bg-panel-surface hover:bg-panel-bg'}`}
        >
          <p className="text-xs text-panel-muted">Vencidas / Vencen hoy</p>
          <p className={`font-heading text-2xl font-semibold ${urgentes > 0 ? 'text-estado-error' : 'text-panel-text'}`}>{urgentes}</p>
          <p className="mt-0.5 text-[11px] text-panel-muted">{plazos.vencidas} vencidas · {plazos.vencen_hoy} hoy</p>
        </Link>

        <Link
          href={urlCombinada(ruta, actuales, { plazo: parametro(parametros, 'plazo') === 'por_vencer' ? null : 'por_vencer' })}
          className={`rounded-xl border p-4 shadow-sm transition ${parametro(parametros, 'plazo') === 'por_vencer' ? 'border-amber-500 bg-amber-50/70' : 'border-panel-border bg-panel-surface hover:bg-panel-bg'}`}
        >
          <p className="text-xs text-panel-muted">Por vencer (≤ 3 días)</p>
          <p className={`font-heading text-2xl font-semibold ${plazos.por_vencer > 0 ? 'text-amber-700' : 'text-panel-text'}`}>{plazos.por_vencer}</p>
          <p className="mt-0.5 text-[11px] text-panel-muted">Atención prioritaria</p>
        </Link>

        <Link
          href={urlCombinada(ruta, actuales, { responsable: parametro(parametros, 'responsable') === 'sin_asignar' ? null : 'sin_asignar' })}
          className={`rounded-xl border p-4 shadow-sm transition ${parametro(parametros, 'responsable') === 'sin_asignar' ? 'border-academico-700 bg-academico-50/50' : 'border-panel-border bg-panel-surface hover:bg-panel-bg'}`}
        >
          <p className="text-xs text-panel-muted">Filtro rápido</p>
          <p className="font-heading text-lg font-semibold text-academico-700">
            {parametro(parametros, 'responsable') === 'sin_asignar' ? 'Mostrando sin asignar' : 'Ver sin asignar'}
          </p>
          <p className="mt-0.5 text-[11px] text-panel-muted">O usa «Mis casos» en el filtro</p>
        </Link>
      </div>

      <FiltrosListado tono={tono} ruta={ruta} hayFiltros={hayFiltros} ocultos={sort !== '' ? { sort } : undefined}>
        <CampoBusqueda tono={tono} nombre="busqueda" valor={parametro(parametros, 'busqueda')} marcador="N.º o nombre del consumidor" />
        <SelectorFiltro tono={tono} nombre="tipo" etiqueta="Tipo" valor={parametro(parametros, 'tipo')} opciones={{ reclamo: 'Reclamo', queja: 'Queja' }} />
        <SelectorFiltro
          tono={tono}
          nombre="estado"
          etiqueta="Estado"
          valor={parametro(parametros, 'estado')}
          opciones={Object.fromEntries(Object.entries(ESTADOS_RECLAMACION).map(([clave, { texto }]) => [clave, texto]))}
        />
        <SelectorFiltro tono={tono} nombre="canal" etiqueta="Canal" valor={parametro(parametros, 'canal')} opciones={CANALES_RECLAMACION} />
        <SelectorFiltro tono={tono} nombre="responsable" etiqueta="Responsable" valor={parametro(parametros, 'responsable')} opciones={opcionesResponsable} />
        <SelectorFiltro tono={tono} nombre="plazo" etiqueta="Plazo" valor={parametro(parametros, 'plazo')} opciones={PLAZOS_RECLAMACION} />
        <CampoFecha tono={tono} nombre="desde" etiqueta="Desde" valor={parametro(parametros, 'desde')} max={parametro(parametros, 'hasta') || undefined} />
        <CampoFecha tono={tono} nombre="hasta" etiqueta="Hasta" valor={parametro(parametros, 'hasta')} min={parametro(parametros, 'desde') || undefined} />
        <SelectorPorPagina tono={tono} valor={parametro(parametros, 'per_page')} />
      </FiltrosListado>

      {filas.length === 0 ? (
        hayFiltros ? (
          <EstadoSinResultados titulo="Ninguna reclamación coincide con los filtros" texto="Prueba con otros criterios o limpia los filtros." />
        ) : (
          <EstadoVacio titulo="Todavía no hay reclamaciones" texto="Las quejas y reclamos del libro virtual aparecerán aquí." />
        )
      ) : (
        <TablaReclamaciones
          filas={filas}
          total={meta.total}
          hoy={hoy}
          ruta={ruta}
          tono={tono}
          sort={sort}
          parametrosOrden={actualesOrden}
          responsables={meta.responsables ?? []}
          pie={<Paginacion meta={meta} ruta={ruta} parametros={actuales} />}
        />
      )}
    </div>
  );
}
