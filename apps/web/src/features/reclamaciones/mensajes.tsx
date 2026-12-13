import Link from 'next/link';
import { BarraFiltros, CampoBusqueda, CampoFecha, RangoFechas, SelectorFiltro, SelectorPorPagina } from '@/components/panel/barra-filtros';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Paginacion, type MetaListado } from '@/components/panel/paginacion';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeRespuestaContacto } from '@/lib/panel/contacto';
import { fecha } from '@/lib/panel/formato';
import { definirListado, type ParametrosUrl } from '@/lib/panel/listado';
import { conConsulta, rutas } from '@/lib/panel/rutas';
import { BotonAtender, MenuContacto } from './acciones';

interface MensajeContacto {
  id: string;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  asunto: string;
  mensaje: string;
  estado: 'nuevo' | 'atendido';
  recibido_local: string | null;
  atendido_por: string | null;
  atendido_local: string | null;
}

const LISTADO = definirListado({
  api: 'compartido/reclamaciones-mensajes',
  ruta: rutas.reclamaciones.listado(),
  parametros: ['busqueda', 'estado', 'asunto', 'desde', 'hasta', 'per_page', 'page'] as const,
});

const ESTADOS: Record<string, string> = { nuevo: 'Sin atender', atendido: 'Atendidos' };

/**
 * Mensajes de «Contáctanos». Contienen datos personales: se usan solo para responder a la persona. `conVista` agrega el
 * parámetro `vista=mensajes` cuando conviven con el libro en la misma ruta.
 */
export async function MensajesContacto({ parametros, conVista }: { parametros: ParametrosUrl; conVista: boolean }) {
  const l = LISTADO.leer(parametros);
  const base: Record<string, string> = conVista ? { vista: 'mensajes' } : {};
  const rutaVista = rutas.reclamaciones.listado(base);
  const conBase = (href: string) => {
    const [ruta = '', consulta = ''] = href.split('?');
    return conConsulta(ruta, { ...base, ...Object.fromEntries(new URLSearchParams(consulta)) });
  };
  const resultado = await consultarPanel<{ data: MensajeContacto[]; meta: MetaListado & { asuntos?: string[] } }>(l.rutaApi, rutas.reclamaciones.listado({ ...base, ...l.actuales }));

  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { data: mensajes, meta } = resultado.datos;
  const asuntos = [...new Set([...(meta.asuntos ?? []), ...mensajes.map((m) => m.asunto)].filter(Boolean))];
  const nuevosVisibles = mensajes.filter((m) => m.estado === 'nuevo').map((m) => m.id);
  const aplicados = l
    .aplicados({
      busqueda: (v) => `Búsqueda: ${v}`,
      estado: (v) => ESTADOS[v] ?? v,
      asunto: (v) => `Asunto: ${v}`,
      desde: (v) => `Desde ${fecha(v)}`,
      hasta: (v) => `Hasta ${fecha(v)}`,
    })
    // Las fichas conservan la vista al quitar un filtro.
    .map((a) => ({ ...a, quitar: conBase(a.quitar) }));

  return (
    <>
      <BarraFiltros
        ruta={rutas.reclamaciones.listado()}
        rutaLimpiar={rutaVista}
        aplicados={aplicados}
        ocultos={base}
        busqueda={<CampoBusqueda nombre="busqueda" valor={l.valor('busqueda')} marcador="Nombre, correo, asunto o texto" etiqueta="Buscar mensaje" />}
        acciones={<BotonAtender identificadores={nuevosVisibles} />}
        opcionesVista={<SelectorPorPagina valor={l.valor('per_page')} />}
      >
        <SelectorFiltro nombre="estado" etiqueta="Estado" valor={l.valor('estado')} opciones={ESTADOS} />
        {asuntos.length > 0 ? <SelectorFiltro nombre="asunto" etiqueta="Asunto" valor={l.valor('asunto')} opciones={Object.fromEntries(asuntos.map((a) => [a, a]))} /> : null}
        <RangoFechas>
          <CampoFecha nombre="desde" etiqueta="Desde" valor={l.valor('desde')} max={l.valor('hasta') || undefined} />
          <CampoFecha nombre="hasta" etiqueta="Hasta" valor={l.valor('hasta')} min={l.valor('desde') || undefined} />
        </RangoFechas>
      </BarraFiltros>

      {mensajes.length === 0 ? (
        l.hayFiltros ? (
          <EstadoSinResultados
            titulo="Ningún mensaje coincide con los filtros"
            texto="Prueba con otro criterio o limpia los filtros."
            accion={
              <Button variant="outline" asChild>
                <Link href={rutaVista}>Limpiar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVacio titulo="Todavía no hay mensajes" texto="Lo que la gente escriba en «Contáctanos» aparecerá aquí." />
        )
      ) : (
        <>
          <ul className="space-y-3" aria-label={`Mensajes (${meta.total})`}>
            {mensajes.map((m) => (
              <li key={m.id}>
                <Card>
                  <CardHeader>
                    <div className="min-w-0 flex-1 basis-56">
                      <CardTitle>{m.nombre}</CardTitle>
                      <CardDescription className="break-all">
                        {[m.telefono, m.correo].filter(Boolean).join(' · ') || 'Sin datos de contacto'} · {m.recibido_local ?? '—'}
                      </CardDescription>
                    </div>
                    <CardAction>
                      <EtiquetaTono tono="info" texto={m.asunto} />
                      <EtiquetaTono tono={m.estado === 'nuevo' ? 'aviso' : 'exito'} texto={m.estado === 'nuevo' ? 'Sin atender' : 'Atendido'} />
                    </CardAction>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <p className="text-sm whitespace-pre-line text-foreground">{m.mensaje}</p>
                  </CardContent>
                  <CardFooter className="justify-between gap-3 border-t border-border pt-3">
                    <MenuContacto
                      etiqueta={`Contactar a ${m.nombre}`}
                      telefono={m.telefono}
                      correo={m.correo}
                      mensaje={mensajeRespuestaContacto({ nombre: m.nombre, asunto: m.asunto })}
                      asunto={`Re: ${m.asunto}`}
                    />
                    {m.estado === 'nuevo' ? (
                      <BotonAtender id={m.id} />
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Atendido{m.atendido_por ? ` por ${m.atendido_por}` : ''}
                        {m.atendido_local ? ` el ${m.atendido_local}` : ''}.
                      </p>
                    )}
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
          <Paginacion suelta meta={meta} ruta={rutas.reclamaciones.listado()} parametros={{ ...base, ...l.actuales }} />
        </>
      )}
    </>
  );
}
