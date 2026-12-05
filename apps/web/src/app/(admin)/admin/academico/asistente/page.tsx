import Link from 'next/link';
import { Suspense } from 'react';
import { BarraFiltros, CampoBusqueda, SelectorFiltro } from '@/components/panel/barra-filtros';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { PestanasEnlace } from '@/components/panel/pestanas-enlace';
import { Seccion } from '@/components/panel/seccion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConversacionesAsistente } from '@/features/asistente/conversaciones';
import { MetricasAsistente } from '@/features/asistente/metricas';
import { ProbadorAsistente } from '@/features/asistente/probador';
import { ETAPAS, etiquetaTema } from '@/features/asistente/temas';
import type { DatosAsistente, VistaAsistente } from '@/features/asistente/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { definirListado, type Listado, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Asistente virtual' };

const RUTA = rutas.asistente();

const LISTADO = definirListado({
  api: 'compartido/asistente',
  ruta: RUTA,
  parametros: ['vista', 'busqueda', 'etapa', 'intent', 'fuente', 'voto', 'canal', 'dias', 'page'] as const,
});
type Parametro = (typeof LISTADO.definicion.parametros)[number];

const VISTAS: readonly { id: VistaAsistente; etiqueta: string; href: string }[] = [
  { id: 'resumen', etiqueta: 'Resumen', href: RUTA },
  { id: 'conversaciones', etiqueta: 'Conversaciones', href: rutas.asistente({ vista: 'conversaciones' }) },
  { id: 'probar', etiqueta: 'Probar asistente', href: rutas.asistente({ vista: 'probar' }) },
];

const OPCIONES_FUENTE: Record<string, string> = { advisor: 'Respondida', respaldo: 'Contingencia o privacidad' };
const OPCIONES_VOTO: Record<string, string> = { up: 'Útil', down: 'No útil' };
const OPCIONES_CANAL: Record<string, string> = { admin: 'Probador del panel' };

export default function AsistentePage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense
      fallback={
        <>
          <CabeceraPagina titulo="Asistente virtual" descripcion="Revisa cómo se usa el asistente, lee sus conversaciones y pruébalo." />
          <Skeleton className="h-96 rounded-card" aria-label="Cargando el asistente" />
        </>
      }
    >
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const parametros = await searchParams;
  const l = LISTADO.leer(parametros);
  const vista: VistaAsistente = VISTAS.find((v) => v.id === l.valor('vista'))?.id ?? 'resumen';
  const resultado = await consultarPanel<{ data: DatosAsistente; meta?: MetaListado }>(l.rutaApi, l.rutaPagina);

  const cabecera = (habilitado?: boolean) => (
    <CabeceraPagina
      titulo="Asistente virtual"
      descripcion="Revisa cómo se usa el asistente, lee sus conversaciones y pruébalo."
      meta={habilitado === undefined ? undefined : <EtiquetaTono tono={habilitado ? 'exito' : 'aviso'} texto={habilitado ? 'Horus AI activo' : 'Contingencia institucional'} />}
    />
  );

  if (resultado.estado === 'prohibido') return <>{cabecera()}<EstadoProhibido volver={rutas.inicio} /></>;
  if (resultado.estado !== 'ok') return <>{cabecera()}<EstadoError texto="Inténtalo de nuevo en unos minutos." /></>;

  const datos = resultado.datos.data;

  return (
    <>
      {cabecera(datos.horus_ai?.habilitado === true)}
      <PestanasEnlace etiqueta="Secciones del asistente" pestanas={VISTAS} activa={vista} className="mb-6" />

      {vista === 'resumen' ? datos.metricas ? <MetricasAsistente metricas={datos.metricas} /> : <EstadoError texto="Inténtalo de nuevo en unos minutos." /> : null}

      {vista === 'conversaciones' ? <Conversaciones datos={datos} meta={resultado.datos.meta} l={l} /> : null}

      {vista === 'probar' ? (
        <Seccion id="titulo-probador" titulo="Probador" descripcion="Responde con Horus AI y, si no está disponible, con la contingencia institucional.">
          <ProbadorAsistente />
        </Seccion>
      ) : null}
    </>
  );
}

function Conversaciones({ datos, meta, l }: { datos: DatosAsistente; meta?: MetaListado; l: Listado<Parametro> }) {
  const conversaciones = datos.conversaciones;
  if (!conversaciones) return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const hayFiltros = Object.keys(l.actuales).some((n) => n !== 'vista' && n !== 'dias');
  const temas: Record<string, string> = Object.fromEntries([['sin_dato', etiquetaTema('sin_dato')], ...(datos.temas ?? []).map((t) => [t, etiquetaTema(t)])]);
  const etapas: Record<string, string> = Object.fromEntries(
    Object.entries(ETAPAS)
      .filter(([clave]) => clave !== 'whatsapp' || datos.con_whatsapp)
      // El filtro «Interesado» trae también a quien quiere matricularse, aunque su tarjeta no repita la etiqueta.
      .map(([clave, etapa]) => [clave, clave === 'interesado' ? `${etapa.etiqueta} (incluye matrícula)` : etapa.etiqueta]),
  );
  const rutaLimpia = rutas.asistente({ vista: 'conversaciones' });
  const aplicados = l.aplicados({
    busqueda: (v) => `Búsqueda: ${v}`,
    etapa: (v) => `Etapa: ${ETAPAS[v]?.etiqueta ?? v}`,
    intent: (v) => `Tema: ${etiquetaTema(v)}`,
    fuente: (v) => OPCIONES_FUENTE[v] ?? v,
    voto: (v) => `Voto: ${OPCIONES_VOTO[v] ?? v}`,
    canal: (v) => OPCIONES_CANAL[v] ?? v,
    dias: (v) => `Últimos ${v} días`,
  });

  return (
    <>
      <BarraFiltros
        ruta={RUTA}
        rutaLimpiar={rutaLimpia}
        aplicados={aplicados}
        ocultos={{ vista: 'conversaciones', dias: l.valor('dias') }}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Buscar en las respuestas" />}
      >
        <SelectorFiltro nombre="etapa" etiqueta="Etapa" valor={l.valor('etapa')} opciones={etapas} todos="Todas" />
        <SelectorFiltro nombre="intent" etiqueta="Tema" valor={l.valor('intent')} opciones={temas} />
        <SelectorFiltro nombre="fuente" etiqueta="Resultado" valor={l.valor('fuente')} opciones={OPCIONES_FUENTE} />
        {datos.con_votos ? <SelectorFiltro nombre="voto" etiqueta="Voto" valor={l.valor('voto')} opciones={OPCIONES_VOTO} /> : null}
        {datos.separa_canal ? <SelectorFiltro nombre="canal" etiqueta="Origen" valor={l.valor('canal')} opciones={OPCIONES_CANAL} todos="Sitio público" /> : null}
      </BarraFiltros>

      <p className="mb-4 text-sm text-muted-foreground">
        Por privacidad no se guarda lo que escribe el visitante: verás el tema de su consulta y lo que respondió el asistente.
      </p>

      {conversaciones.length === 0 ? (
        hayFiltros ? (
          <EstadoSinResultados
            titulo="Ninguna conversación coincide"
            texto="Prueba con otro filtro o límpialos."
            accion={
              <Button variant="outline" asChild>
                <Link href={rutaLimpia}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay conversaciones" texto="Aparecerán aquí las del sitio público." />
        )
      ) : (
        <>
          <ConversacionesAsistente conversaciones={conversaciones} />
          {meta ? <Paginacion meta={meta} ruta={RUTA} parametros={l.actuales} suelta /> : null}
        </>
      )}
    </>
  );
}
