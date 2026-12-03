import Link from 'next/link';
import { BookOpen, CalendarClock, ClipboardCheck, CircleDollarSign, Gauge, Hourglass, Landmark, MessageCircle, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Insignia } from '@/components/shared/ui/insignia';
import { TarjetaKpi } from '@/components/shared/ui/tarjeta-kpi';
import type { ResumenAcademico } from '@/features/academico/tipos';
import { fecha, moneda, numero } from '@/lib/panel/formato';
import { enlaceWaMe, mensajeRecordatorioCuota } from '@/lib/panel/whatsapp-plantillas';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';

type Datos = ResumenAcademico;

function GrupoTablero({ id, titulo, descripcion, children }: { id: string; titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="font-heading text-base font-semibold text-panel-text">{titulo}</h2>
        {descripcion ? <p className="text-xs text-panel-muted">{descripcion}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Tarjeta que además lleva a donde se resuelve lo pendiente. */
function TarjetaAccion({ href, alerta, ...tarjeta }: { href: string; alerta: boolean; etiqueta: string; valor: string; detalle?: string; icono: ReactNode }) {
  return (
    <Link
      href={href}
      className={`block rounded-xl outline-offset-2 transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-academico-700 ${alerta ? 'ring-2 ring-amber-400/70' : ''}`}
    >
      <TarjetaKpi tono="academico" {...tarjeta} />
    </Link>
  );
}

/**
 * Cifras del tablero de Horus Academic. Cada bloque llega del servidor SOLO si la persona tiene el permiso de su módulo, así que aquí
 * basta con mostrar lo que venga: nunca se calcula ni se «oculta» nada en el navegador.
 */
export function TableroAcademico({ datos }: { datos: Datos }) {
  const a = datos.acciones ?? {};
  const n = datos.negocio ?? {};
  const ac = datos.academico ?? {};
  const sg = datos.seguimiento ?? {};
  const sal = datos.salud_grupo ?? {};
  const i = datos.indicadores;

  const acciones = [
    a.pagos_por_confirmar && (
      <TarjetaAccion
        key="confirmar"
        href="/admin/academico/matriculas?estado_cobro=pendiente"
        alerta={a.pagos_por_confirmar.cantidad > 0}
        etiqueta="Pagos por confirmar"
        valor={numero(a.pagos_por_confirmar.cantidad)}
        detalle={a.pagos_por_confirmar.cantidad > 0 ? `${moneda(a.pagos_por_confirmar.monto)} esperando confirmación.` : 'Sin pagos pendientes.'}
        icono={<Hourglass className="h-5 w-5" />}
      />
    ),
    a.matriculas_con_saldo && (
      <TarjetaAccion
        key="saldo"
        href="/admin/academico/matriculas?estado_cobro=con_saldo"
        alerta={(a.cuotas?.vencidas ?? 0) > 0}
        etiqueta="Saldo por cobrar"
        valor={moneda(a.matriculas_con_saldo.monto)}
        detalle={`${numero(a.matriculas_con_saldo.cantidad)} matrícula(s) con saldo${detalleSaldo(a.cuotas)}`}
        icono={<CircleDollarSign className="h-5 w-5" />}
      />
    ),
    n.cobrado_mes !== undefined && (
      <TarjetaAccion
        key="cobrado"
        href="/admin/academico/matriculas?estado_cobro=pagada"
        alerta={false}
        etiqueta="Cobrado en el mes"
        valor={moneda(n.cobrado_mes)}
        detalle="Pagos confirmados menos reversos."
        icono={<Landmark className="h-5 w-5" />}
      />
    ),
    i.matriculas_mes !== undefined && (
      <TarjetaAccion
        key="matriculas"
        href="/admin/academico/matriculas"
        alerta={false}
        etiqueta="Matrículas del mes"
        valor={numero(i.matriculas_mes)}
        detalle={tendencia(i.matriculas_mes, i.matriculas_mes_anterior)}
        icono={<Users className="h-5 w-5" />}
      />
    ),
    a.ediciones && (a.ediciones.por_cerrar > 0 || a.ediciones.por_iniciar > 0) && (
      <TarjetaAccion
        key="ediciones"
        href="/admin/academico/convocatorias"
        alerta
        etiqueta="Convocatorias por atender"
        valor={numero(a.ediciones.por_cerrar + a.ediciones.por_iniciar)}
        detalle={`${numero(a.ediciones.por_cerrar)} por cerrar · ${numero(a.ediciones.por_iniciar)} por iniciar.`}
        icono={<CalendarClock className="h-5 w-5" />}
      />
    ),
    RECLAMACIONES_EN_PANEL && a.reclamaciones && (
      <TarjetaAccion
        key="reclamaciones"
        href="/admin/academico/reclamaciones?estado=abierto"
        alerta={a.reclamaciones.vencidas + a.reclamaciones.vencen_hoy > 0}
        etiqueta="Plazos de reclamaciones"
        valor={numero(a.reclamaciones.vencidas + a.reclamaciones.vencen_hoy + a.reclamaciones.por_vencer)}
        detalle={
          a.reclamaciones.vencidas + a.reclamaciones.vencen_hoy + a.reclamaciones.por_vencer === 0
            ? 'Todas dentro del plazo.'
            : `${numero(a.reclamaciones.vencidas)} vencida(s) · ${numero(a.reclamaciones.vencen_hoy)} vencen hoy · ${numero(a.reclamaciones.por_vencer)} por vencer.`
        }
        icono={<MessageCircle className="h-5 w-5" />}
      />
    ),
    ac.satisfaccion && (
      <TarjetaAccion
        key="satisfaccion"
        href="/admin/academico/convocatorias"
        alerta={ac.satisfaccion.felices_pct !== null && ac.satisfaccion.felices_pct < 60}
        etiqueta="Satisfacción (90 días)"
        valor={ac.satisfaccion.felices_pct === null ? '—' : `${numero(ac.satisfaccion.felices_pct)} %`}
        detalle={
          ac.satisfaccion.respondidas === 0
            ? `Sin respuestas aún (${numero(ac.satisfaccion.emitidas)} encuestas emitidas).`
            : `Alumnos satisfechos · ${numero(ac.satisfaccion.respondidas)} de ${numero(ac.satisfaccion.emitidas)} respondieron (${numero(ac.satisfaccion.tasa_respuesta ?? 0)} %).`
        }
        icono={<Gauge className="h-5 w-5" />}
      />
    ),
    sg.aprobaciones_pendientes !== undefined && sg.aprobaciones_pendientes > 0 && (
      <TarjetaAccion
        key="aprobaciones"
        href="/admin/academico/aprobaciones"
        alerta
        etiqueta="Aprobaciones pendientes"
        valor={numero(sg.aprobaciones_pendientes)}
        detalle="Solicitudes esperando tu decisión."
        icono={<ClipboardCheck className="h-5 w-5" />}
      />
    ),
  ].filter(Boolean);

  if (acciones.length === 0) {
    if (i.estudiantes_activos !== undefined) {
      acciones.push(
        <TarjetaAccion
          key="estudiantes"
          href="/admin/academico/estudiantes"
          alerta={false}
          etiqueta="Estudiantes activos"
          valor={numero(i.estudiantes_activos)}
          detalle="Directorio estudiantil vigente."
          icono={<Users className="h-5 w-5" />}
        />,
      );
    }
    if (i.cursos_activos !== undefined) {
      acciones.push(
        <TarjetaAccion
          key="cursos"
          href="/admin/academico/cursos"
          alerta={false}
          etiqueta="Cursos activos"
          valor={numero(i.cursos_activos)}
          detalle="Oferta académica disponible."
          icono={<BookOpen className="h-5 w-5" />}
        />,
      );
    }
  }

  const sinContenido = acciones.length === 0 && !ac.cupos && !sal.cuotas_vencidas;
  if (sinContenido) return null;

  return (
    <div className="space-y-6">
      {acciones.length > 0 ? (
        <section aria-label="Indicadores principales" className="space-y-2">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{acciones}</div>
          {a.ediciones && a.ediciones.lista_por_cerrar.length > 0 ? (
            <p className="text-xs text-panel-muted">
              Convocatorias por cerrar:{' '}
              {a.ediciones.lista_por_cerrar.map((e, k) => (
                <span key={e.identificador}>
                  {k > 0 ? ', ' : ''}
                  <Link href={`/admin/academico/convocatorias/${e.identificador}`} className="font-semibold text-academico-700 underline-offset-4 hover:underline">
                    {e.codigo}
                  </Link>
                </span>
              ))}
              .
            </p>
          ) : null}
        </section>
      ) : null}

      {ac.cupos || sal.cuotas_vencidas ? (
        <GrupoTablero
          id="titulo-academico"
          titulo="Seguimiento operativo"
          descripcion="Cupos en convocatorias vigentes y cuotas vencidas con contacto directo por WhatsApp."
        >
          <div className={`grid gap-6 ${ac.cupos && sal.cuotas_vencidas ? 'xl:grid-cols-2' : ''}`}>
            {ac.cupos ? (
              <Lista titulo="Cupos por convocatoria" vacio="No hay convocatorias abiertas ni en curso.">
                {ac.cupos.map((c) => (
                  <li key={c.identificador} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <Link href={`/admin/academico/convocatorias/${c.identificador}`} className="min-w-0 truncate font-medium text-panel-text hover:text-academico-800 hover:underline">
                      <span className="font-mono text-xs text-panel-muted">{c.codigo}</span> {c.curso}
                    </Link>
                    <span className="shrink-0 tabular-nums text-panel-muted">
                      {c.ocupados}/{c.maximo} · <strong className={c.libres === 0 ? 'text-estado-error' : 'text-panel-text'}>{c.libres} libres</strong>
                    </span>
                  </li>
                ))}
              </Lista>
            ) : null}

            {sal.cuotas_vencidas ? (
              <Lista titulo="Cuotas vencidas" vacio="No hay cuotas vencidas.">
                {sal.cuotas_vencidas.map((c, idx) => {
                  const wa = enlaceWaMe(c.telefono, mensajeRecordatorioCuota({ estudiante: c.estudiante, curso: c.concepto, saldo: c.saldo, vence: fecha(c.vence) }));
                  const destino = c.matricula_id ? `/admin/academico/matriculas/${c.matricula_id}` : '/admin/academico/matriculas?estado_cobro=pendiente';
                  return (
                    <li key={`${c.obligacion}-${c.vence}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <Link href={destino} className="block truncate font-medium text-panel-text hover:text-academico-800 hover:underline">
                          {c.estudiante}
                        </Link>
                        <p className="truncate text-xs text-panel-muted">{c.concepto} · venció {fecha(c.vence)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Insignia color="rojo">{moneda(c.saldo)}</Insignia>
                        {wa ? (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Recordar por WhatsApp"
                            aria-label={`Recordar cuota vencida a ${c.estudiante} por WhatsApp`}
                            className="rounded-lg border border-emerald-600/30 bg-emerald-50 p-1.5 text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </Lista>
            ) : null}
          </div>
        </GrupoTablero>
      ) : null}
    </div>
  );
}

function Lista({ titulo, vacio, children }: { titulo: string; vacio: string; children: ReactNode[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-panel-border bg-panel-surface shadow-sm">
      <h3 className="flex items-center gap-2 px-4 pt-4 text-sm font-semibold text-panel-text">
        <Gauge className="h-4 w-4 text-panel-muted" aria-hidden="true" />
        {titulo}
      </h3>
      {children.length === 0 ? <p className="px-4 py-8 text-center text-sm text-panel-muted">{vacio}</p> : <ul className="mt-2 divide-y divide-panel-border border-t border-panel-border">{children}</ul>}
    </div>
  );
}

function detalleSaldo(cuotas?: NonNullable<Datos['acciones']>['cuotas']): string {
  if (!cuotas) return '.';
  const partes: string[] = [];
  if (cuotas.vencidas > 0) {
    partes.push(`${numero(cuotas.vencidas)} ${cuotas.vencidas === 1 ? 'cuota vencida' : 'cuotas vencidas'} (${moneda(cuotas.monto_vencido)})`);
  }
  if (cuotas.por_vencer > 0) {
    partes.push(`${numero(cuotas.por_vencer)} por vencer (${moneda(cuotas.monto_por_vencer)})`);
  }
  return partes.length > 0 ? ` · ${partes.join(' · ')}.` : '.';
}

/** «+3 frente al mes anterior (5)»; sin referencia anterior, solo el dato disponible. */
function tendencia(actual: number, anterior: number | undefined): string {
  if (anterior === undefined) return 'Mes en curso (Lima).';
  const diferencia = actual - anterior;
  const texto = diferencia === 0 ? 'Igual que el mes anterior' : `${diferencia > 0 ? '+' : ''}${diferencia} frente al mes anterior`;
  return `${texto} (${anterior}).`;
}

