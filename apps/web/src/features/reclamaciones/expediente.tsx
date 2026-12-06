import { CheckCircle2, Circle, Printer } from 'lucide-react';
import Link from 'next/link';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { LineaTiempo } from '@/components/panel/linea-tiempo';
import { ListaDatos, Seccion, Tarjeta } from '@/components/panel/seccion';
import { Alerta } from '@/components/shared/ui/alerta';
import { Button } from '@/components/ui/button';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import { mensajeRespuestaReclamacion } from '@/lib/panel/contacto';
import { estado, type Tono } from '@/lib/panel/estados';
import { fecha, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';
import { BotonDescargarPdfHoja, BotonReintento, MenuContacto } from './acciones';
import { GestionReclamacion } from './gestion/gestion';
import { operacionesDe } from './gestion/operaciones';

type Expediente = ExpedienteReclamacion;

const TONO_ENVIO: Record<string, Tono> = { enviado: 'exito', fallido: 'peligro' };

/** Etapas del caso: recibida → asignada → respuesta en curso → cerrada. */
function etapas(r: Expediente, meta: MetaExpediente) {
  const asignada = r.responsable !== null;
  const respuestaEnCurso = meta.respuesta_correo === 'pendiente' || meta.respuesta_correo === 'procesando' || meta.respuesta_correo === 'fallido';
  const cerrada = r.estado !== 'abierto';
  return [
    { etiqueta: 'Recibida', completa: true, actual: !asignada && !respuestaEnCurso && !cerrada },
    { etiqueta: asignada ? 'En gestión' : 'Por asignar', completa: asignada || respuestaEnCurso || cerrada, actual: asignada && !respuestaEnCurso && !cerrada },
    { etiqueta: meta.respuesta_correo === 'fallido' ? 'Envío fallido' : 'Respuesta', completa: cerrada, actual: respuestaEnCurso },
    { etiqueta: r.estado === 'concluido_por_acuerdo' ? 'Concluida' : 'Respondida', completa: cerrada, actual: cerrada },
  ];
}

function Etapas({ r, meta }: { r: Expediente; meta: MetaExpediente }) {
  return (
    <Tarjeta className="mb-6 p-2">
      <ol aria-label="Etapas del expediente" className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {etapas(r, meta).map((p, i) => (
          <li
            key={p.etiqueta}
            aria-current={p.actual ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-control px-3 py-2 text-sm',
              p.actual ? 'bg-primary text-primary-foreground' : p.completa ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {p.completa && !p.actual ? (
              <CheckCircle2 className="size-4 shrink-0 text-success-fg" aria-hidden="true" />
            ) : (
              <Circle className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              <span className="tabular">{i + 1}.</span> {p.etiqueta}
            </span>
          </li>
        ))}
      </ol>
    </Tarjeta>
  );
}

function Avisos({ r, meta }: { r: Expediente; meta: MetaExpediente }) {
  const avisos = [
    meta.propuesta_vencida ? (
      <Alerta key="propuesta" tipo="info">
        La ventana de la propuesta de solución terminó el {fecha(r.suspension_hasta)}. El proceso diario de vencimientos reanudará el plazo.
      </Alerta>
    ) : meta.aviso_plazo === 'vence' ? (
      <Alerta key="plazo" tipo="error">El plazo legal de respuesta vence hoy o ya está vencido ({fecha(r.fecha_limite)}).</Alerta>
    ) : meta.aviso_plazo === 'por_vencer' ? (
      <Alerta key="plazo" tipo="aviso">El plazo legal de respuesta está por vencer ({fecha(r.fecha_limite)}).</Alerta>
    ) : null,
    meta.respuesta_correo === 'fallido' ? (
      <Alerta key="correo" tipo="error">
        El correo con la respuesta no se pudo enviar: el consumidor no la recibió y el caso sigue abierto. Reinténtalo en «Envíos al consumidor» o registra una carta.
      </Alerta>
    ) : meta.respuesta_correo === 'pendiente' || meta.respuesta_correo === 'procesando' ? (
      <Alerta key="correo" tipo="aviso">La respuesta por correo todavía no se ha enviado: el caso sigue abierto hasta que salga.</Alerta>
    ) : null,
    r.estado === 'abierto' && !meta.correo_activo ? (
      <Alerta key="apagado" tipo="aviso">El envío de correos del libro está apagado: nada de lo que registres llegará por correo.</Alerta>
    ) : null,
  ].filter(Boolean);
  return avisos.length > 0 ? <div className="mb-6 space-y-3">{avisos}</div> : null;
}

function Detalle({ r }: { r: Expediente }) {
  return (
    <Seccion id="titulo-detalle" titulo="Detalle del caso">
      {r.tipo === 'reclamo' ? (
        <div className="mb-4 rounded-control border border-border bg-muted/50 p-3 text-sm">
          <p>
            <span className="text-muted-foreground">Bien contratado: </span>
            <span className="font-medium text-foreground">{r.bien.tipo ?? '—'}</span>
            {r.bien.monto ? <span className="text-foreground tabular"> · S/ {r.bien.monto}</span> : null}
          </p>
          {r.bien.descripcion ? <p className="mt-1 text-muted-foreground">{r.bien.descripcion}</p> : null}
        </div>
      ) : null}
      <div className="grid gap-4 text-sm md:grid-cols-2">
        <div>
          <h3 className="mb-1 font-medium text-foreground">Detalle</h3>
          <p className="whitespace-pre-line text-foreground">{r.detalle}</p>
        </div>
        <div>
          <h3 className="mb-1 font-medium text-foreground">Pedido del consumidor</h3>
          <p className="whitespace-pre-line text-foreground">{r.pedido}</p>
        </div>
      </div>
      {r.respuesta ? (
        <div className="mt-4 border-t border-border pt-4 text-sm">
          <h3 className="mb-1 font-medium text-foreground">Respuesta formal emitida</h3>
          <p className="whitespace-pre-line text-foreground">{r.respuesta}</p>
        </div>
      ) : null}
    </Seccion>
  );
}

function Historial({ r }: { r: Expediente }) {
  return (
    <Seccion id="titulo-historial" titulo="Historial de actuaciones" descripcion={plural(r.historial.length, 'actuación', 'actuaciones')}>
      {r.historial.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay actuaciones registradas.</p>
      ) : (
        <LineaTiempo
          etiqueta="Actuaciones del expediente"
          eventos={r.historial.map((a, i) => ({
            id: `${a.evento}-${i}`,
            titulo: a.etiqueta,
            cuando: `${a.fecha_local} (Lima)`,
            autor: a.actor,
            tono: a.transicion ? estado('reclamacion', a.transicion.a).tono : 'neutro',
            detalle:
              a.transicion || a.detalles.length > 0 || a.nota ? (
                <div className="space-y-1">
                  {a.transicion ? (
                    <p>
                      Estado: {estado('reclamacion', a.transicion.de).texto} → {estado('reclamacion', a.transicion.a).texto}
                    </p>
                  ) : null}
                  {a.detalles.length > 0 ? <p>{a.detalles.join(' · ')}</p> : null}
                  {a.nota ? <p className="mt-1 rounded-control border border-border bg-muted/50 p-2 whitespace-pre-line text-foreground">{a.nota}</p> : null}
                </div>
              ) : undefined,
          }))}
        />
      )}
    </Seccion>
  );
}

function Envios({ r, meta }: { r: Expediente; meta: MetaExpediente }) {
  return (
    <Seccion id="titulo-envios" titulo="Envíos al consumidor" descripcion="Constancia de copias y respuestas remitidas." sinRelleno>
      {r.envios.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">No hay envíos registrados.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {r.envios.map((envio) => (
            <li key={envio.id} className="space-y-1 px-5 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">
                  {envio.tipo} · {envio.canal}
                </p>
                <EtiquetaTono tono={TONO_ENVIO[envio.estado] ?? 'info'} texto={envio.estado_etiqueta} />
              </div>
              <p className="text-xs break-all text-muted-foreground">{envio.destinatario}</p>
              <p className="text-xs text-muted-foreground">
                {envio.fecha_local ? `${envio.fecha_es_de_envio ? 'Enviado' : 'Registrado'} ${envio.fecha_local} (Lima)` : '—'}
                {envio.intentos > 0 ? ` · ${plural(envio.intentos, 'intento')}` : ''}
              </p>
              {envio.error_codigo ? <p className="text-xs text-danger-fg">Código: {envio.error_codigo}</p> : null}
              {envio.constancia ? <p className="text-xs text-muted-foreground">Constancia: {envio.constancia}</p> : null}
              {envio.reintentable && meta.puede_gestionar ? (
                <div className="pt-1">
                  <BotonReintento expedienteId={r.id} envioId={envio.id} correoActivo={meta.correo_activo} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

function Consumidor({ r, meta }: { r: Expediente; meta: MetaExpediente }) {
  const c = r.consumidor;
  const nombre = `${c.nombres} ${c.apellidos}`;
  const mensaje = mensajeRespuestaReclamacion({ nombre, numero: r.numero });
  return (
    <Seccion
      id="titulo-consumidor"
      titulo="Consumidor"
      descripcion="Datos personales: solo para atender este caso."
      acciones={<MenuContacto etiqueta={`Contactar a ${nombre}`} telefono={c.telefono} correo={c.email} mensaje={mensaje} asunto={`Libro de reclamaciones · Expediente ${r.numero}`} />}
    >
      <ListaDatos
        filas={[
          ['Nombre', nombre],
          ['Documento', `${c.tipo_documento.toUpperCase()} ${c.numero_documento}`],
          ['Domicilio', c.domicilio],
          ['Teléfono', c.telefono],
          ['Correo', <span key="correo" className="break-all">{c.email}</span>],
          ...(meta.estudiante_relacionado
            ? [
                [
                  'Estudiante vinculado',
                  <Link key="est" href={rutas.estudiantes.detalle(meta.estudiante_relacionado.id)} className="font-medium text-primary hover:underline">
                    {meta.estudiante_relacionado.nombre}
                  </Link>,
                ] as const,
              ]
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
      <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">«Contactar» es un canal auxiliar: no sustituye la respuesta formal del libro.</p>
    </Seccion>
  );
}

/** Expediente de una hoja del libro: resolución formal en el área principal y gestión interna en el lateral. */
export function ExpedienteReclamacionVista({ r, meta }: { r: Expediente; meta: MetaExpediente }) {
  const conGestion = operacionesDe(meta, 'gestion').length > 0;
  return (
    <>
      <CabeceraPagina
        titulo={`Hoja N.º ${r.numero}`}
        descripcion={`${r.tipo === 'reclamo' ? 'Reclamo' : 'Queja'} recibido el ${r.recibida_local} (Lima).`}
        migas={[{ etiqueta: 'Reclamaciones', href: rutas.reclamaciones.listado() }, { etiqueta: r.numero }]}
        meta={<EtiquetaEstado dominio="reclamacion" valor={r.estado} />}
        acciones={
          <>
            <Button variant="outline" asChild>
              <Link href={rutas.reclamaciones.hoja(r.id)}>
                <Printer aria-hidden="true" />
                Vista imprimible
              </Link>
            </Button>
            <BotonDescargarPdfHoja expedienteId={r.id} numero={r.numero} />
          </>
        }
      />

      <Etapas r={r} meta={meta} />
      <Avisos r={r} meta={meta} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <Detalle r={r} />
          <Seccion id="titulo-resolucion" titulo="Resolución formal" descripcion="La respuesta formal queda registrada como constancia oficial del libro y detiene el plazo legal.">
            <GestionReclamacion expediente={r} meta={meta} modo="resolucion" />
          </Seccion>
          <Historial r={r} />
          <Envios r={r} meta={meta} />
        </div>

        <div className="min-w-0 space-y-6">
          <Seccion id="titulo-resumen" titulo="Datos del expediente">
            <ListaDatos
              filas={[
                ['Fecha límite', fecha(r.fecha_limite)],
                ['Canal de recepción', r.canal === 'respaldo' ? `Libro físico (#${r.numero_hoja_respaldo ?? '—'})` : 'Libro virtual'],
                ['Respuesta preferida', r.canal_respuesta === 'carta' ? 'Carta' : 'Correo electrónico'],
                ['Responsable', r.responsable ? (r.responsable.nombre ?? `Usuario N.º ${r.responsable.id}`) : 'Sin asignar'],
                ...(r.suspension_desde && r.suspension_hasta ? [['Plazo suspendido', `Del ${fecha(r.suspension_desde)} al ${fecha(r.suspension_hasta)}`] as const] : []),
                ...(r.respondida_local ? [['Respondida', `${r.respondida_local} (Lima)`] as const] : []),
              ]}
            />
          </Seccion>
          {conGestion ? (
            <Seccion id="titulo-gestion" titulo="Gestión interna" descripcion="Responsable, tipo y notas internas.">
              <GestionReclamacion expediente={r} meta={meta} modo="gestion" />
            </Seccion>
          ) : null}
          <Consumidor r={r} meta={meta} />
        </div>
      </div>
    </>
  );
}
