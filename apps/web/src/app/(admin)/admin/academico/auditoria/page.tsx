import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, CampoFecha, RangoFechas, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BotonDetalleAuditoria } from '@/features/auditoria/detalle-modal';
import { enlaceEntidad } from '@/features/auditoria/enlaces';
import { esLectura, formatearDetalleAuditoria, tonoAccion } from '@/features/auditoria/formato-detalle';
import type { OpcionAuditoria, RegistroAuditoria } from '@/features/notificaciones/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { fecha, hoyLima, sumarDias } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Historial de actividad' };

const RUTA = rutas.auditoria();

const LISTADO = definirListado({
  api: 'compartido/auditoria',
  ruta: RUTA,
  parametros: ['accion', 'modelo', 'usuario', 'desde', 'hasta', 'sort', 'per_page', 'page'] as const,
  ordenPredeterminado: '-fecha',
});

/** Acción que registra un intento de acceso fallido (atajo «Accesos fallidos»). */
const ACCESO_FALLIDO = 'login_failed';

const TITULO = 'Historial de actividad';
const DESCRIPCION = 'Registro de acciones del personal, pagos, certificados y accesos al panel.';

export default function AuditoriaPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense
      fallback={
        <>
          <CabeceraPagina titulo={TITULO} descripcion={DESCRIPCION} />
          <Skeleton className="h-96 rounded-card" aria-label="Cargando el historial" />
        </>
      }
    >
      <Registros searchParams={searchParams} />
    </Suspense>
  );
}

const MAX_RESUMEN_TABLA = 3;

const COLUMNAS: readonly ColumnaTabla<RegistroAuditoria>[] = [
  {
    id: 'accion',
    cabecera: 'Qué hizo',
    principal: true,
    celda: (r) => {
      const lectura = esLectura(r.accion);
      return (
        <div className={lectura ? 'space-y-1 opacity-80' : 'space-y-1'}>
          <EtiquetaTono tono={tonoAccion(r.accion)} texto={r.accion_etiqueta} />
          {r.modelo_etiqueta ? (
            <p className="text-xs text-muted-foreground">
              {r.modelo_etiqueta}
              {r.modelo_id !== null ? <NumeroEntidad registro={r} /> : null}
            </p>
          ) : null}
        </div>
      );
    },
  },
  {
    id: 'persona',
    cabecera: 'Persona',
    celda: (r) => (
      <div className="min-w-40">
        <p className="font-medium text-foreground">{r.usuario?.nombre ?? 'Sistema automático'}</p>
        {r.usuario ? <p className="mt-0.5 text-xs break-all text-muted-foreground">{r.usuario.email}</p> : null}
      </div>
    ),
  },
  {
    id: 'detalle',
    cabecera: 'Detalle',
    celda: (r) => {
      const items = formatearDetalleAuditoria(r.resumen);
      if (items.length === 0) {
        return <span className="text-xs text-muted-foreground">{esLectura(r.accion) ? 'Consulta de listado' : '—'}</span>;
      }
      const visibles = items.slice(0, MAX_RESUMEN_TABLA);
      const restantes = items.length - visibles.length;
      return (
        <div className="max-w-sm min-w-52 space-y-0.5 text-sm">
          {visibles.map((item, idx) => (
            <p key={`${item.etiqueta}-${idx}`} className="truncate">
              <span className="text-muted-foreground">{item.etiqueta}: </span>
              <span className="font-medium text-foreground">{item.valor}</span>
            </p>
          ))}
          {restantes > 0 ? (
            <p className="text-xs text-muted-foreground">+{restantes} dato{restantes === 1 ? '' : 's'} más en Detalle</p>
          ) : null}
        </div>
      );
    },
  },
  {
    id: 'fecha',
    cabecera: 'Fecha y hora',
    orden: 'fecha',
    celda: (r) => <span className="whitespace-nowrap text-xs text-muted-foreground tabular">{r.fecha_local}</span>,
  },
];

function NumeroEntidad({ registro }: { registro: RegistroAuditoria }) {
  const enlace = enlaceEntidad(registro.modelo, registro.modelo_id);
  const texto = `n.º ${registro.modelo_id}`;
  return enlace ? (
    <Link href={enlace} className="ml-1 font-medium text-primary underline-offset-2 hover:underline">
      {texto}
    </Link>
  ) : (
    <span className="ml-1">{texto}</span>
  );
}

async function Registros({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const resultado = await consultarPanel<{ data: RegistroAuditoria[]; meta: MetaListado & { acciones?: OpcionAuditoria[]; secciones?: OpcionAuditoria[] } }>(
    l.rutaApi,
    l.rutaPagina,
  );

  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { data: registros, meta } = resultado.datos;
  const acciones = Object.fromEntries((meta.acciones ?? []).map((o) => [o.clave, o.etiqueta]));
  const secciones = Object.fromEntries((meta.secciones ?? []).map((o) => [o.clave, o.etiqueta]));
  const hoy = hoyLima();

  const claveModelo = (nombre: string) =>
    meta.secciones?.find((o) => o.clave === nombre || o.clave.endsWith(`\\${nombre}`))?.clave ?? nombre;

  // Atajos: filtros frecuentes en un clic. El que coincide exactamente con la URL se marca como actual.
  const atajos: Array<{ etiqueta: string; valores: Record<string, string>; href: string; actual: boolean }> = [
    { etiqueta: 'Todos', valores: {} },
    { etiqueta: 'Hoy', valores: { desde: hoy, hasta: hoy } },
    { etiqueta: 'Últimos 7 días', valores: { desde: sumarDias(hoy, -6), hasta: hoy } },
    { etiqueta: 'Accesos fallidos', valores: { accion: ACCESO_FALLIDO } },
    { etiqueta: 'Pagos', valores: { modelo: claveModelo('TransaccionPago') } },
    { etiqueta: 'Certificados', valores: { modelo: claveModelo('Certificado') } },
  ].map((a) => {
    const filtros = Object.entries(l.actuales).filter(([n]) => n !== 'sort' && n !== 'per_page');
    const valores = a.valores as Record<string, string>;
    const actual = filtros.length === Object.keys(valores).length && Object.entries(valores).every(([n, v]) => l.actuales[n] === v);
    return { etiqueta: a.etiqueta, valores, actual, href: rutas.auditoria(valores) };
  });

  const aplicados = l.aplicados({
    accion: (v) => `Acción: ${acciones[v] ?? v}`,
    modelo: (v) => `Sobre: ${secciones[v] ?? v}`,
    usuario: (v) => `Persona: ${v}`,
    desde: (v) => `Desde ${fecha(v)}`,
    hasta: (v) => `Hasta ${fecha(v)}`,
  });

  return (
    <>
      <CabeceraPagina
        titulo={TITULO}
        descripcion={DESCRIPCION}
        acciones={<BotonExportarListado ruta="compartido/auditoria/exportar" filtros={l.consultaExportacion} permiso="auditoria.ver" />}
      />

      <nav aria-label="Atajos del historial" className="mb-4 flex flex-wrap items-center gap-2">
        {atajos.map((a) => (
          <Button key={a.etiqueta} variant={a.actual ? 'secondary' : 'outline'} size="sm" asChild>
            <Link href={a.href} aria-current={a.actual ? 'page' : undefined}>
              {a.etiqueta}
            </Link>
          </Button>
        ))}
      </nav>

      <BarraFiltros
        ruta={RUTA}
        aplicados={aplicados}
        busqueda={<CampoBusqueda nombre="usuario" valor={l.valor('usuario')} marcador="Nombre o correo" etiqueta="Buscar por persona" />}
        opcionesVista={<SelectorPorPagina valor={l.valor('per_page')} />}
      >
        <SelectorFiltro nombre="accion" etiqueta="Qué se hizo" valor={l.valor('accion')} opciones={acciones} todos="Todo" />
        <SelectorFiltro nombre="modelo" etiqueta="Sobre qué" valor={l.valor('modelo')} opciones={secciones} todos="Todo" />
        <RangoFechas>
          <CampoFecha nombre="desde" etiqueta="Desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
          <CampoFecha nombre="hasta" etiqueta="Hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
        </RangoFechas>
      </BarraFiltros>

      {registros.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún registro coincide con los filtros"
            texto="Prueba con otros criterios o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={RUTA}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay actividad registrada" texto="Las acciones del personal aparecerán aquí." />
        )
      ) : (
        <TablaDatos
          titulo={`Registros (${meta.total})`}
          columnas={COLUMNAS}
          filas={registros}
          clave={(r) => r.id}
          acciones={(r) => <BotonDetalleAuditoria registro={r} enlace={enlaceEntidad(r.modelo, r.modelo_id)} />}
          orden={{ actual: meta.orden || l.orden, ruta: RUTA, parametros: l.actuales }}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} />}
          anchoMinimo="52rem"
        />
      )}
    </>
  );
}
