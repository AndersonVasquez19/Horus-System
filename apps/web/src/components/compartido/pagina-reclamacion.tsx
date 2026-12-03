import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, Printer } from 'lucide-react';
import { Suspense } from 'react';
import { Alerta } from '@/components/shared/ui/alerta';
import { BotonesContacto } from '@/components/shared/ui/acciones-contacto';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia } from '@/components/shared/ui/insignia';
import { EsqueletoFicha, ListaDatos, Seccion } from '@/components/shared/ui/tabla';
import type { TonoUi } from '@/components/shared/ui/boton';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeRespuestaReclamacion } from '@/lib/panel/contacto';
import { fecha } from '@/lib/panel/formato';
import { BotonDescargarPdfHoja, BotonReintento, GestionReclamacion } from './gestion-reclamacion';
import { ESTADOS_RECLAMACION } from './pagina-reclamaciones';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pasosCicloVida(r: ExpedienteReclamacion, meta: MetaExpediente) {
  const asignada = r.responsable !== null;
  const respuestaEnCurso = meta.respuesta_correo === 'pendiente' || meta.respuesta_correo === 'procesando' || meta.respuesta_correo === 'fallido';
  const cerrada = r.estado === 'respondido' || r.estado === 'concluido_por_acuerdo';
  return [
    { numero: 1, etiqueta: 'Recibida', completo: true, activo: !asignada && !respuestaEnCurso && !cerrada },
    { numero: 2, etiqueta: asignada ? 'En gestión' : 'Por asignar', completo: asignada || respuestaEnCurso || cerrada, activo: asignada && !respuestaEnCurso && !cerrada },
    { numero: 3, etiqueta: meta.respuesta_correo === 'fallido' ? 'Envío fallido' : 'Respuesta', completo: cerrada, activo: respuestaEnCurso },
    { numero: 4, etiqueta: r.estado === 'concluido_por_acuerdo' ? 'Concluida' : 'Respondida', completo: cerrada, activo: cerrada },
  ];
}

/** Expediente de una reclamación. La monta cada panel bajo `/admin/<panel>/reclamaciones/[id]`. */
export function PaginaReclamacion({ tono, params }: { tono: TonoUi; params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EsqueletoFicha etiqueta="Cargando la reclamación" />}>
      <Expediente tono={tono} params={params} />
    </Suspense>
  );
}

async function Expediente({ tono, params }: { tono: TonoUi; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listado = `/admin/${tono}/reclamaciones`;
  const volver = (
    <Link href={listado} className="inline-flex items-center gap-1 text-sm font-semibold text-panel-text hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver al libro de reclamaciones
    </Link>
  );

  if (!UUID.test(id)) return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;

  const resultado = await consultarPanel<{ data: ExpedienteReclamacion; meta: MetaExpediente }>(`compartido/reclamaciones/${id}`, `${listado}/${id}`);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={`/admin/${tono}`} />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="La reclamación no existe" accion={volver} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." accion={volver} />;

  const { data: r, meta } = resultado.datos;
  const estado = ESTADOS_RECLAMACION[r.estado] ?? { texto: r.estado, color: 'gris' as const };
  const c = r.consumidor;
  const pasos = pasosCicloVida(r, meta);

  return (
    <>
      <EncabezadoPagina
        titulo={`Hoja N.º ${r.numero}`}
        descripcion={`${r.tipo === 'reclamo' ? 'Reclamo' : 'Queja'} recibido el ${r.recibida_local} (Lima) · Libro Virtual LRV-HORUS-2026-001`}
        migas={[{ etiqueta: 'Inicio', href: `/admin/${tono}` }, { etiqueta: 'Reclamaciones', href: listado }, { etiqueta: r.numero }]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`${listado}/${r.id}/hoja`} className="inline-flex items-center gap-2 rounded-lg border border-panel-border bg-panel-surface px-3.5 py-2 text-sm font-semibold text-panel-text hover:bg-panel-bg">
              <Printer className="h-4 w-4" aria-hidden="true" /> Vista imprimible
            </Link>
            <BotonDescargarPdfHoja expedienteId={r.id} numero={r.numero} tono={tono} />
          </div>
        }
      />

      {/* Stepper de ciclo de vida */}
      <ol aria-label="Ciclo de vida del expediente" className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-panel-border bg-panel-surface p-3 shadow-sm sm:grid-cols-4">
        {pasos.map((p) => (
          <li
            key={p.numero}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
              p.activo
                ? 'bg-academico-700 text-white'
                : p.completo
                  ? 'bg-emerald-50 text-emerald-900'
                  : 'bg-panel-bg text-panel-muted'
            }`}
          >
            {p.completo && !p.activo ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{p.numero}. {p.etiqueta}</span>
          </li>
        ))}
      </ol>

      <div className="mb-6 space-y-3">
        {meta.propuesta_vencida ? (
          <Alerta tipo="info">La ventana de la propuesta de solución terminó el {fecha(r.suspension_hasta)}. El proceso diario de vencimientos reanudará el plazo.</Alerta>
        ) : meta.aviso_plazo === 'vence' ? (
          <Alerta tipo="error">El plazo legal de respuesta vence hoy o ya está vencido ({fecha(r.fecha_limite)}).</Alerta>
        ) : meta.aviso_plazo === 'por_vencer' ? (
          <Alerta tipo="aviso">El plazo legal de respuesta está por vencer ({fecha(r.fecha_limite)}).</Alerta>
        ) : null}
        {meta.respuesta_correo === 'fallido' ? (
          <Alerta tipo="error">El correo con la respuesta no se pudo enviar: el consumidor no la recibió y el caso sigue abierto. Reinténtalo en «Envíos al consumidor» o registra una carta.</Alerta>
        ) : meta.respuesta_correo === 'pendiente' || meta.respuesta_correo === 'procesando' ? (
          <Alerta tipo="aviso">La respuesta por correo todavía no se ha enviado: el caso sigue abierto hasta que salga.</Alerta>
        ) : null}
        {r.estado === 'abierto' && !meta.correo_activo ? (
          <Alerta tipo="aviso">El envío de correos del libro está apagado: nada de lo que registres llegará por correo.</Alerta>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Columna principal (2/3): Contenido del reclamo + Resolución + Historial + Envíos */}
        <div className="space-y-6 xl:col-span-2">
          <Seccion id="titulo-detalle" titulo="Detalle del caso" acciones={<Insignia color={estado.color}>{estado.texto}</Insignia>}>
            {r.tipo === 'reclamo' ? (
              <div className="mb-4 rounded-lg border border-panel-border bg-panel-bg p-3 text-xs">
                <span className="font-semibold uppercase text-panel-muted">Bien contratado: </span>
                <span className="font-medium text-panel-text">{r.bien.tipo ?? '—'}</span>
                {r.bien.monto ? <span className="text-panel-text"> · S/ {r.bien.monto}</span> : null}
                {r.bien.descripcion ? <p className="mt-1 text-panel-muted">{r.bien.descripcion}</p> : null}
              </div>
            ) : null}

            <div className="grid gap-4 text-sm md:grid-cols-2">
              <div>
                <h3 className="mb-1 font-semibold text-panel-text">Detalle</h3>
                <p className="whitespace-pre-line text-panel-text">{r.detalle}</p>
              </div>
              <div>
                <h3 className="mb-1 font-semibold text-panel-text">Pedido del consumidor</h3>
                <p className="whitespace-pre-line text-panel-text">{r.pedido}</p>
              </div>
            </div>
            {r.respuesta ? (
              <div className="mt-4 border-t border-panel-border pt-4 text-sm">
                <h3 className="mb-1 font-semibold text-panel-text">Respuesta formal emitida</h3>
                <p className="whitespace-pre-line text-panel-text">{r.respuesta}</p>
              </div>
            ) : null}
          </Seccion>

          <Seccion id="titulo-resolucion" titulo="Resolución formal" descripcion="La respuesta formal queda registrada como constancia oficial del libro y detiene el plazo legal.">
            <GestionReclamacion expediente={r} meta={meta} tono={tono} modo="resolucion" />
          </Seccion>

          <Seccion id="titulo-historial" titulo="Historial de actuaciones" descripcion={`${r.historial.length} ${r.historial.length === 1 ? 'actuación' : 'actuaciones'}`}>
            {r.historial.length === 0 ? (
              <p className="text-sm text-panel-muted">No hay actuaciones registradas.</p>
            ) : (
              <ol className="space-y-4 border-l-2 border-panel-border pl-5">
                {r.historial.map((actuacion, indice) => (
                  <li key={`${actuacion.evento}-${indice}`} className="text-sm">
                    <p className="font-semibold text-panel-text">{actuacion.etiqueta}</p>
                    <p className="text-xs text-panel-muted">{actuacion.fecha_local} (Lima) · {actuacion.actor}</p>
                    {actuacion.transicion ? (
                      <p className="text-xs text-panel-text">
                        Estado: {ESTADOS_RECLAMACION[actuacion.transicion.de]?.texto ?? actuacion.transicion.de} → {ESTADOS_RECLAMACION[actuacion.transicion.a]?.texto ?? actuacion.transicion.a}
                      </p>
                    ) : null}
                    {actuacion.detalles.length > 0 ? <p className="text-xs text-panel-muted">{actuacion.detalles.join(' · ')}</p> : null}
                    {actuacion.nota ? <p className="mt-1 whitespace-pre-line rounded-lg border border-panel-border bg-panel-bg p-2 text-panel-text">{actuacion.nota}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </Seccion>

          <Seccion id="titulo-envios" titulo="Envíos al consumidor" descripcion="Constancia de copias y respuestas remitidas." sinRelleno>
            {r.envios.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-panel-muted">No hay envíos registrados.</p>
            ) : (
              <ul className="divide-y divide-panel-border">
                {r.envios.map((envio) => (
                  <li key={envio.id} className="space-y-1 px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-panel-text">{envio.tipo} · {envio.canal}</p>
                      <Insignia color={envio.estado === 'enviado' ? 'verde' : envio.estado === 'fallido' ? 'rojo' : 'azul'}>{envio.estado_etiqueta}</Insignia>
                    </div>
                    <p className="text-xs text-panel-muted">{envio.destinatario}</p>
                    <p className="text-xs text-panel-muted">
                      {envio.fecha_local ? `${envio.fecha_es_de_envio ? 'Enviado' : 'Registrado'} ${envio.fecha_local} (Lima)` : '—'}
                      {envio.intentos > 0 ? ` · ${envio.intentos} ${envio.intentos === 1 ? 'intento' : 'intentos'}` : ''}
                    </p>
                    {envio.error_codigo ? <p className="text-xs text-estado-error">Código: {envio.error_codigo}</p> : null}
                    {envio.constancia ? <p className="text-xs text-panel-muted">Constancia: {envio.constancia}</p> : null}
                    {envio.reintentable && meta.puede_gestionar ? (
                      <div className="pt-1"><BotonReintento expedienteId={r.id} envioId={envio.id} correoActivo={meta.correo_activo} tono={tono} /></div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Seccion>
        </div>

        {/* Columna lateral (1/3): Triage interno + Datos del expediente + Consumidor */}
        <div className="space-y-6">
          <Seccion id="titulo-resumen" titulo="Datos del expediente">
            <ListaDatos
              filas={[
                ['Fecha límite', fecha(r.fecha_limite)],
                ['Canal de recepción', r.canal === 'respaldo' ? `Libro físico (#${r.numero_hoja_respaldo ?? '—'})` : 'Libro Virtual'],
                ['Respuesta preferida', r.canal_respuesta === 'carta' ? 'Carta' : 'Correo electrónico'],
                ['Responsable', r.responsable ? (r.responsable.nombre ?? `Usuario N.º ${r.responsable.id}`) : 'Sin asignar'],
                ...(r.suspension_desde && r.suspension_hasta ? [['Plazo suspendido', `Del ${fecha(r.suspension_desde)} al ${fecha(r.suspension_hasta)}`] as const] : []),
                ...(r.respondida_local ? [['Respondida', `${r.respondida_local} (Lima)`] as const] : []),
              ]}
            />
          </Seccion>

          {meta.operaciones.some((op) => ['responsable', 'tipo', 'nota'].includes(op)) ? (
            <Seccion id="titulo-triage" titulo="Triage interno" descripcion="Organiza responsable, tipo o deja notas internas.">
              <GestionReclamacion expediente={r} meta={meta} tono={tono} modo="triage" />
            </Seccion>
          ) : null}

          <Seccion id="titulo-consumidor" titulo="Consumidor" descripcion="Datos personales: solo para atender este caso.">
            <ListaDatos
              filas={[
                ['Nombre', `${c.nombres} ${c.apellidos}`],
                ['Documento', `${c.tipo_documento.toUpperCase()} ${c.numero_documento}`],
                ['Domicilio', c.domicilio],
                ['Teléfono', c.telefono],
                ['Correo', c.email],
                ...(meta.estudiante_relacionado
                  ? [['Estudiante vinculado', <Link key="est" href={`/admin/academico/estudiantes/${meta.estudiante_relacionado.id}`} className="font-semibold text-academico-700 hover:underline">{meta.estudiante_relacionado.nombre}</Link>] as const]
                  : []),
                ...(c.representante
                  ? [
                      ['Representante', c.representante.nombre ?? '—'] as const,
                      ['Domicilio rep.', c.representante.domicilio ?? '—'] as const,
                      ['Teléfono rep.', c.representante.telefono ?? '—'] as const,
                      ['Correo rep.', c.representante.email ?? '—'] as const,
                    ]
                  : []),
              ]}
            />
            <div className="mt-4 space-y-2 border-t border-panel-border pt-3">
              <p className="text-[11px] text-panel-muted">Contacto auxiliar (no sustituye la respuesta formal del libro):</p>
              <BotonesContacto
                telefono={c.telefono}
                email={c.email}
                mensajeWa={mensajeRespuestaReclamacion({ nombre: `${c.nombres} ${c.apellidos}`, numero: r.numero })}
                asuntoCorreo={`Libro de reclamaciones · Expediente ${r.numero}`}
                cuerpoCorreo={mensajeRespuestaReclamacion({ nombre: `${c.nombres} ${c.apellidos}`, numero: r.numero })}
              />
            </div>
          </Seccion>
        </div>
      </div>
    </>
  );
}
