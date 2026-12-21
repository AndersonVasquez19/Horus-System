import Link from 'next/link';
import { Suspense } from 'react';
import { AccionesMatricula, BotonGenerarCobro, TarjetaContactoMatricula } from '@/features/academico/matriculas/acciones';
import { BotonEmitirCertificadoMatricula } from '@/features/academico/certificados/emision';
import { AccionesObligacion } from '@/features/academico/pagos/acciones-obligacion';
import { BotonReciboPdf } from '@/features/academico/pagos/recibo-pdf';
import { BotonCrearObligacion } from '@/features/academico/pagos/crear-obligacion';
import { ResumenFinanciero } from '@/features/academico/pagos/resumen-financiero';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoNoEncontrado, EstadoProhibido } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { LineaTiempo, type EventoLinea } from '@/components/panel/linea-tiempo';
import { ListaDatos, Seccion } from '@/components/panel/seccion';
import { Alerta } from '@/components/shared/ui/alerta';
import { Skeleton } from '@/components/ui/skeleton';
import type { EventoHistorial, MatriculaDetalle, ObligacionDetalle } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeBienvenida } from '@/lib/panel/contacto';
import { estado } from '@/lib/panel/estados';
import { etiqueta, fecha, fechaHora } from '@/lib/panel/formato';
import { parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Matrícula · Gestión académica' };

// Rutas dinámicas sin prerender (ver la nota de cursos/[id]).
export const instant = false;

const LISTADO = rutas.matriculas.listado();

export default function MatriculaDetallePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<ParametrosUrl> }) {
  return (
    <Suspense fallback={<EsqueletoFicha />}>
      <Ficha params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<ParametrosUrl> }) {
  const { id } = await params;
  const consulta = await searchParams;
  if (!/^\d{1,10}$/.test(id)) return <EstadoNoEncontrado volver={LISTADO} />;

  const resultado = await consultarPanel<{ data: MatriculaDetalle }>(`academico/matriculas/${id}`, rutas.matriculas.detalle(id));
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado === 'no_encontrado') return <EstadoNoEncontrado volver={LISTADO} />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const m = resultado.datos.data;
  const vigente = !m.eliminado && m.estado !== 'anulada';
  const mostrarPagos = vigente || Boolean(m.obligacion_identificador);
  const bienvenida = mensajeBienvenida({ nombre: m.estudiante?.nombre ?? 'estudiante', curso: m.curso?.nombre ?? 'nuestro curso', edicion: m.convocatoria?.codigo });

  return (
    <div className="space-y-6">
      <CabeceraPagina
        titulo={`Matrícula #${m.id}`}
        descripcion={[m.estudiante?.nombre, m.curso?.nombre].filter(Boolean).join(' · ')}
        migas={[{ etiqueta: 'Matrículas', href: LISTADO }, { etiqueta: `#${m.id}` }]}
        meta={
          <>
            {m.estado === 'anulada' ? <EtiquetaEstado dominio="matricula" valor="anulada" /> : <EtiquetaEstado dominio="cobro" valor={m.estado_cobro ?? 'sin_obligacion'} />}
            {m.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminada" /> : null}
          </>
        }
        acciones={
          <AccionesMatricula
            matricula={m}
            abrirEditarInicial={parametro(consulta, 'editar') === '1'}
            accionCertificado={
              m.certificado_vigente ? (
                <Link
                  href={rutas.certificados.listado({ busqueda: m.certificado_vigente })}
                  className="inline-flex h-9 items-center rounded-control border border-border px-3 text-sm font-medium text-foreground hover:bg-accent"
                  title="Esta matrícula ya tiene un certificado vigente"
                >
                  Certificado {m.certificado_vigente}
                </Link>
              ) : vigente ? (
                <BotonEmitirCertificadoMatricula matriculaId={m.id} />
              ) : null
            }
          />
        }
      />

      {m.eliminado || m.motivo_anulacion ? (
        <div className="space-y-3">
          {m.eliminado ? <Alerta tipo="aviso">Esta matrícula está eliminada y no ocupa cupo.</Alerta> : null}
          {m.motivo_anulacion ? (
            <Alerta tipo="aviso" titulo={m.eliminado ? 'Motivo de eliminación' : 'Motivo de anulación'}>
              {m.motivo_anulacion}
            </Alerta>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="min-w-0 space-y-6 xl:col-span-7">
          {mostrarPagos ? (
            <Suspense fallback={<Skeleton className="h-56 rounded-card" aria-label="Cargando pagos y comprobantes" />}>
              <Pagos matriculaId={m.id} permiteCrear={vigente} />
            </Suspense>
          ) : null}

          <Seccion id="titulo-matricula" titulo="Detalle académico">
            <ListaDatos
              filas={[
                [
                  'Curso',
                  m.curso ? (
                    <Link href={rutas.cursos.detalle(m.curso.id)} className="hover:text-primary">
                      {m.curso.nombre} <span className="font-panel-mono text-xs font-normal text-muted-foreground">{m.curso.codigo}</span>
                    </Link>
                  ) : (
                    '—'
                  ),
                ],
                [
                  'Convocatoria',
                  m.convocatoria ? (
                    <Link href={rutas.convocatorias.detalle(m.convocatoria.identificador)} className="font-panel-mono hover:text-primary">
                      {m.convocatoria.codigo}
                    </Link>
                  ) : (
                    <span className="font-normal text-muted-foreground">Sin convocatoria asignada</span>
                  ),
                ],
                ['Fecha de matrícula', <span key="fecha" className="tabular">{fecha(m.fecha)}</span>],
              ]}
            />
          </Seccion>
        </div>

        <div className="min-w-0 space-y-6 xl:col-span-5">
          <Seccion id="titulo-estudiante" titulo="Estudiante y contacto">
            <TarjetaContactoMatricula
              estudiante={m.estudiante}
              mensajeWa={bienvenida}
              asuntoCorreo={`Bienvenida · ${m.curso?.nombre ?? 'Horus Group'}`}
              cuerpoCorreo={bienvenida}
            />
          </Seccion>

          <Seccion id="titulo-historial" titulo="Historial" descripcion={`Registrada ${fecha(m.creado_en)} · actualizada ${fecha(m.actualizado_en)}`}>
            {(m.historial ?? []).length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Sin operaciones registradas.</p>
            ) : (
              <LineaTiempo etiqueta="Historial de la matrícula" eventos={(m.historial ?? []).map(aEvento)} />
            )}
          </Seccion>
        </div>
      </div>
    </div>
  );
}

/** Un cambio del historial como evento de la línea de tiempo: el tono es el del estado al que llegó. */
function aEvento(e: EventoHistorial): EventoLinea {
  const campos = e.campos.map((c) => etiqueta('campoMatricula', c));
  const detalle = [
    e.estado_anterior && e.estado_nuevo
      ? `${etiqueta('estadoMatricula', e.estado_anterior)} → ${etiqueta('estadoMatricula', e.estado_nuevo)}`
      : e.estado_nuevo
        ? `Estado: ${etiqueta('estadoMatricula', e.estado_nuevo)}`
        : null,
    e.efecto_cupo ? etiqueta('efectoCupo', e.efecto_cupo) : null,
    campos.length > 0 && e.accion === 'matricula_actualizada' ? `Cambios en: ${campos.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    id: e.id,
    titulo: etiqueta('accionMatricula', e.accion),
    cuando: fechaHora(e.fecha),
    fechaIso: e.fecha,
    detalle: detalle || undefined,
    autor: e.usuario ?? undefined,
    tono: e.estado_nuevo ? estado('matricula', e.estado_nuevo).tono : 'neutro',
  };
}

/** Obligación de pago y comprobantes (solo con `pagos.ver`: sin permiso, Laravel responde 403 y la sección no aparece). */
async function Pagos({ matriculaId, permiteCrear }: { matriculaId: number; permiteCrear: boolean }) {
  const r = await consultarPanel<{ data: ObligacionDetalle | null }>(`academico/matriculas/${matriculaId}/obligacion`, rutas.matriculas.detalle(matriculaId));
  if (r.estado === 'prohibido') return null;
  if (r.estado !== 'ok') {
    return (
      <Seccion id="titulo-pagos" titulo="Pagos y comprobantes">
        <Alerta tipo="error">No se pudieron cargar los pagos de esta matrícula. Inténtalo de nuevo en unos minutos.</Alerta>
      </Seccion>
    );
  }
  const o = r.datos.data;

  if (o === null) {
    if (!permiteCrear) return null;
    return (
      <Seccion id="titulo-pagos" titulo="Pagos y comprobantes" descripcion="Cobro en soles (PEN).">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-sm text-muted-foreground">Esta matrícula todavía no tiene un cobro.</p>
          <div className="flex flex-wrap items-center gap-2">
            <BotonGenerarCobro matriculaId={matriculaId} />
            <BotonCrearObligacion matriculaId={matriculaId} lado="centro" ancho="lg" />
          </div>
        </div>
      </Seccion>
    );
  }

  return (
    <Seccion
      id="titulo-pagos"
      titulo="Pagos y comprobantes"
      descripcion="Estado del cobro en soles (PEN) y comprobantes registrados."
      acciones={<BotonReciboPdf identificador={o.identificador} />}
    >
      <div className="space-y-5">
        <ResumenFinanciero obligacion={o} />
        <div className="border-t border-border pt-4">
          <AccionesObligacion obligacion={o} />
        </div>
      </div>
    </Seccion>
  );
}

function EsqueletoFicha() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando la matrícula">
      <Skeleton className="h-16 w-80" />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-40 rounded-card" />
        </div>
        <div className="space-y-6 xl:col-span-5">
          <Skeleton className="h-52 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      </div>
    </div>
  );
}
