'use client';

import { FileDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton, type TonoUi } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { hoyLima } from '@/lib/panel/formato';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { esFechaCalendarioValida, esTextoSeguro } from '@/lib/panel/validacion';

type Operacion = 'responsable' | 'tipo' | 'nota' | 'propuesta' | 'rechazo' | 'aceptacion' | 'respuesta';

const OPERACIONES_TRIAGE = new Set<Operacion>(['responsable', 'tipo', 'nota']);

const ETIQUETAS: Record<Operacion, string> = {
  responsable: 'Asignar responsable',
  tipo: 'Reclasificar tipo',
  nota: 'Agregar nota interna',
  propuesta: 'Enviar propuesta',
  rechazo: 'Registrar rechazo',
  aceptacion: 'Registrar aceptación',
  respuesta: 'Emitir respuesta formal',
};

const CANALES: Record<'correo' | 'carta', string> = { correo: 'Correo electrónico', carta: 'Carta' };

const PLANTILLAS_PROPUESTA = [
  {
    etiqueta: 'Reprogramación sin costo',
    asunto: 'Propuesta de solución · Reprogramación de matrícula',
    cuerpo: 'Estimado(a),\n\nEn atención a su solicitud, proponemos reprogramar su matrícula a la próxima convocatoria disponible sin costo adicional.\n\nAgradecemos confirmarnos su conformidad por este medio.',
  },
  {
    etiqueta: 'Devolución de pago',
    asunto: 'Propuesta de solución · Devolución de importe abonado',
    cuerpo: 'Estimado(a),\n\nTras revisar su caso, proponemos proceder con la devolución del importe correspondiente dentro de los próximos 5 días hábiles.\n\nSírvase confirmar su conformidad para completar el trámite.',
  },
] as const;

// Solo estructura: la conclusión, el sustento y las medidas las escribe quien responde, según cada caso.
const PLANTILLAS_RESPUESTA = [
  {
    etiqueta: 'Estructura: se atiende el pedido',
    texto: 'Estimado(a),\n\nSobre su hoja de reclamación, tras revisar el caso informamos lo siguiente:\n\n1. Hechos revisados: [completar]\n2. Decisión y sustento: [completar]\n3. Medida que se aplicará y fecha: [completar]\n\nAtentamente,',
  },
  {
    etiqueta: 'Estructura: no se atiende el pedido',
    texto: 'Estimado(a),\n\nSobre su hoja de reclamación, tras revisar el caso informamos lo siguiente:\n\n1. Hechos revisados: [completar]\n2. Motivo por el que no se atiende el pedido, con su sustento: [completar]\n3. Otras alternativas, si las hay: [completar]\n\nAtentamente,',
  },
] as const;

/** Mensaje legible de un error del panel: el primero de validación si lo hay (Laravel ya lo redacta sin datos personales). */
function mensajeDe(error: ErrorPanel): string {
  const primero = error.errors ? Object.values(error.errors)[0]?.[0] : undefined;
  return primero ?? error.message;
}

interface GestionProps {
  expediente: ExpedienteReclamacion;
  meta: MetaExpediente;
  tono: TonoUi;
  /** Permite separar triage interno (lateral) de la resolución formal (área principal). */
  modo?: 'triage' | 'resolucion' | 'todo';
}

/**
 * Gestión del caso. Laravel indica en `meta.operaciones` cuáles admiten el permiso y el estado actual, y vuelve a
 * comprobarlo al ejecutar. Las operaciones que mandan un correo real al consumidor exigen confirmación explícita.
 */
export function GestionReclamacion({ expediente, meta, tono, modo = 'todo' }: GestionProps) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();

  const permitidas = (meta.operaciones as Operacion[]).filter((op) => {
    if (modo === 'triage') return OPERACIONES_TRIAGE.has(op);
    if (modo === 'resolucion') return !OPERACIONES_TRIAGE.has(op);
    return true;
  });

  const inicialOp: Operacion | '' = modo === 'resolucion' && permitidas.includes('respuesta')
    ? 'respuesta'
    : (permitidas[0] ?? '');

  const estadoInicial = (op: Operacion | ''): Record<string, string> => (
    op === 'tipo' ? { tipo: expediente.tipo }
      : op === 'responsable' ? { responsable_id: String(expediente.responsable?.id ?? '') }
        : op === 'respuesta' ? { canal: meta.canales_respuesta[0] ?? 'carta' }
          : op === 'aceptacion' ? { medio: 'correo' }
            : {}
  );

  const [operacion, setOperacion] = useState<Operacion | ''>(inicialOp);
  const [campos, setCampos] = useState<Record<string, string>>(() => estadoInicial(inicialOp));
  const [confirmar, setConfirmar] = useState(false);
  const [confirmarPlantilla, setConfirmarPlantilla] = useState<{ tipo: 'propuesta'; asunto: string; cuerpo: string } | { tipo: 'respuesta'; texto: string } | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (permitidas.length === 0) {
    if (modo === 'resolucion' && expediente.estado !== 'abierto') {
      return (
        <p className="rounded-lg border border-panel-border bg-panel-bg px-4 py-3 text-sm text-panel-muted">
          Este expediente se encuentra cerrado ({expediente.estado === 'concluido_por_acuerdo' ? 'concluido por acuerdo' : 'respondido'}) y no admite nuevas respuestas.
        </p>
      );
    }
    return null;
  }

  const valor = (campo: string) => campos[campo] ?? '';
  const poner = (campo: string) => (e: { target: { value: string } }) => setCampos((actual) => ({ ...actual, [campo]: e.target.value }));
  const err = (campo: string) => errorDeCampo(error, campo);
  const enviaCorreo = meta.correo_activo && (operacion === 'propuesta' || (operacion === 'respuesta' && valor('canal') !== 'carta'));

  function elegir(nueva: Operacion | '') {
    setOperacion(nueva);
    setCampos(estadoInicial(nueva));
    setConfirmar(false);
    setConfirmarPlantilla(null);
    setError(null);
  }

  function aplicarPlantillaPropuesta(asunto: string, cuerpo: string) {
    if ((valor('asunto').trim() !== '' || valor('cuerpo').trim() !== '') && (valor('asunto') !== asunto || valor('cuerpo') !== cuerpo)) {
      setConfirmarPlantilla({ tipo: 'propuesta', asunto, cuerpo });
      return;
    }
    setCampos((actual) => ({ ...actual, asunto, cuerpo }));
  }

  function aplicarPlantillaRespuesta(texto: string) {
    if (valor('respuesta').trim() !== '' && valor('respuesta') !== texto) {
      setConfirmarPlantilla({ tipo: 'respuesta', texto });
      return;
    }
    setCampos((actual) => ({ ...actual, respuesta: texto }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (operacion === '' || enviando) return;

    const hoy = hoyLima();
    const errores: Record<string, string[]> = {};
    const limpio = (campo: string) => valor(campo).trim();

    if (operacion === 'nota') {
      if (limpio('nota') === '') errores.nota = ['Escribe una nota antes de guardar.'];
      else if (!esTextoSeguro(limpio('nota'), true)) errores.nota = ['La nota contiene caracteres no permitidos.'];
    } else if (operacion === 'propuesta') {
      if (limpio('asunto') === '') errores.asunto = ['Indica el asunto de la propuesta.'];
      else if (!esTextoSeguro(limpio('asunto'))) errores.asunto = ['El asunto contiene caracteres no permitidos.'];
      if (limpio('cuerpo') === '') errores.cuerpo = ['Escribe el texto de la propuesta.'];
      else if (!esTextoSeguro(limpio('cuerpo'), true)) errores.cuerpo = ['La propuesta contiene caracteres no permitidos.'];
    } else if (operacion === 'rechazo') {
      const f = limpio('fecha_recepcion');
      if (!esFechaCalendarioValida(f) || f < '2020-01-01' || f > hoy) {
        errores.fecha_recepcion = ['Indica una fecha válida entre 2020 y hoy.'];
      }
      if (limpio('nota') !== '' && !esTextoSeguro(limpio('nota'), true)) {
        errores.nota = ['La nota contiene caracteres no permitidos.'];
      }
    } else if (operacion === 'aceptacion') {
      const f = limpio('fecha_recepcion');
      if (!esFechaCalendarioValida(f) || f < '2020-01-01' || f > hoy) {
        errores.fecha_recepcion = ['Indica una fecha válida entre 2020 y hoy.'];
      }
      if (limpio('constancia') === '') errores.constancia = ['Indica la constancia de aceptación.'];
      else if (!esTextoSeguro(limpio('constancia'), true)) errores.constancia = ['La constancia contiene caracteres no permitidos.'];
    } else if (operacion === 'respuesta') {
      if (limpio('respuesta') === '') errores.respuesta = ['Escribe la respuesta formal.'];
      else if (!esTextoSeguro(limpio('respuesta'), true)) errores.respuesta = ['La respuesta contiene caracteres no permitidos.'];
      if (valor('canal') === 'carta') {
        if (limpio('constancia') === '') errores.constancia = ['Para una respuesta por carta indica fecha, medio y cargo o guía.'];
        else if (!esTextoSeguro(limpio('constancia'))) errores.constancia = ['La constancia contiene caracteres no permitidos.'];
      }
    }
    if (enviaCorreo && !confirmar) {
      errores.confirmar_envio = ['Confirma que deseas enviar un correo real al consumidor.'];
    }
    if (Object.keys(errores).length > 0) {
      setError({ message: 'Revisa los campos marcados.', code: 'validacion', errors: errores });
      return;
    }

    setEnviando(true);
    setError(null);

    const camposLimpios = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v.trim()]));
    const cuerpo: Record<string, unknown> = { operacion, ...camposLimpios };
    if (operacion === 'responsable') cuerpo.responsable_id = limpio('responsable_id') === '' ? null : Number(limpio('responsable_id'));
    if (operacion === 'rechazo' && limpio('nota') === '') delete cuerpo.nota;
    if (operacion === 'respuesta' && limpio('constancia') === '') delete cuerpo.constancia;
    if (enviaCorreo) cuerpo.confirmar_envio = confirmar;

    const resultado = await ejecutar<{ message: string }>(`compartido/reclamaciones/${expediente.id}/gestion`, 'POST', cuerpo);
    setEnviando(false);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }
    mostrar('exito', resultado.datos.message);
    elegir(modo === 'todo' ? '' : (permitidas[0] ?? ''));
    router.refresh();
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {permitidas.length > 1 ? (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-panel-border bg-panel-bg p-1" role="tablist" aria-label="Acciones disponibles">
          {permitidas.map((op) => (
            <button
              key={op}
              type="button"
              role="tab"
              aria-selected={operacion === op}
              onClick={() => elegir(op)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                operacion === op ? 'bg-academico-700 text-white shadow-sm' : 'text-panel-muted hover:bg-panel-surface hover:text-panel-text'
              }`}
            >
              {ETIQUETAS[op]}
            </button>
          ))}
        </div>
      ) : null}

      {operacion !== '' ? (
        <div className="space-y-4">
          {error && !error.errors ? <Alerta tipo="error">{error.message}</Alerta> : null}
          {error?.errors && Object.keys(error.errors).some((campo) => !(campo in campos) && campo !== 'confirmar_envio') ? <Alerta tipo="error">{mensajeDe(error)}</Alerta> : null}

          {operacion === 'responsable' ? (
            <CampoSeleccion
              tono={tono}
              etiqueta="Responsable"
              value={valor('responsable_id')}
              onChange={poner('responsable_id')}
              error={err('responsable_id')}
              opciones={{ '': 'Sin asignar', ...Object.fromEntries(meta.responsables.map((u) => [String(u.id), u.name])) }}
            />
          ) : null}
          {operacion === 'tipo' ? (
            <CampoSeleccion tono={tono} etiqueta="Tipo de registro" value={valor('tipo')} onChange={poner('tipo')} error={err('tipo')} opciones={{ reclamo: 'Reclamo', queja: 'Queja' }} />
          ) : null}
          {operacion === 'nota' ? <CampoArea tono={tono} etiqueta="Nota interna" value={valor('nota')} onChange={poner('nota')} error={err('nota')} maxLength={2000} rows={3} required /> : null}
          {operacion === 'propuesta' ? (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-panel-muted">Plantillas rápidas</p>
                <div className="flex flex-wrap gap-1.5">
                  {PLANTILLAS_PROPUESTA.map((p) => (
                    <button
                      key={p.etiqueta}
                      type="button"
                      onClick={() => aplicarPlantillaPropuesta(p.asunto, p.cuerpo)}
                      className="rounded-lg border border-panel-border bg-panel-bg px-2.5 py-1 text-xs font-medium text-panel-text hover:bg-panel-surface"
                    >
                      {p.etiqueta}
                    </button>
                  ))}
                </div>
              </div>
              <Campo tono={tono} etiqueta="Asunto" value={valor('asunto')} onChange={poner('asunto')} error={err('asunto')} maxLength={200} required />
              <CampoArea tono={tono} etiqueta="Texto de la propuesta" value={valor('cuerpo')} onChange={poner('cuerpo')} error={err('cuerpo')} maxLength={10000} rows={6} required />
            </>
          ) : null}
          {operacion === 'rechazo' ? (
            <>
              <Campo tono={tono} etiqueta="Fecha de recepción del rechazo" type="date" min="2020-01-01" max={hoyLima()} value={valor('fecha_recepcion')} onChange={poner('fecha_recepcion')} error={err('fecha_recepcion')} required />
              <CampoArea tono={tono} etiqueta="Nota (opcional)" value={valor('nota')} onChange={poner('nota')} error={err('nota')} maxLength={2000} rows={3} />
            </>
          ) : null}
          {operacion === 'aceptacion' ? (
            <>
              <Campo tono={tono} etiqueta="Fecha de recepción de la aceptación" type="date" min="2020-01-01" max={hoyLima()} value={valor('fecha_recepcion')} onChange={poner('fecha_recepcion')} error={err('fecha_recepcion')} required />
              <CampoSeleccion tono={tono} etiqueta="Medio" value={valor('medio')} onChange={poner('medio')} error={err('medio')} opciones={{ correo: 'Correo', otro: 'Otro' }} />
              <CampoArea tono={tono} etiqueta="Constancia" value={valor('constancia')} onChange={poner('constancia')} error={err('constancia')} maxLength={2000} rows={3} required />
            </>
          ) : null}
          {operacion === 'respuesta' ? (
            <>
              <CampoSeleccion tono={tono} etiqueta="Canal" value={valor('canal')} onChange={poner('canal')} error={err('canal')} opciones={Object.fromEntries(meta.canales_respuesta.map((clave) => [clave, CANALES[clave]]))} />
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-panel-muted">Plantillas de respuesta (completa lo que está entre corchetes)</p>
                <div className="flex flex-wrap gap-1.5">
                  {PLANTILLAS_RESPUESTA.map((p) => (
                    <button
                      key={p.etiqueta}
                      type="button"
                      onClick={() => aplicarPlantillaRespuesta(p.texto)}
                      className="rounded-lg border border-panel-border bg-panel-bg px-2.5 py-1 text-xs font-medium text-panel-text hover:bg-panel-surface"
                    >
                      {p.etiqueta}
                    </button>
                  ))}
                </div>
              </div>
              <CampoArea tono={tono} etiqueta="Respuesta formal" value={valor('respuesta')} onChange={poner('respuesta')} error={err('respuesta')} maxLength={10000} rows={6} required />
              {valor('canal') === 'carta' ? (
                <Campo tono={tono} etiqueta="Constancia de la carta" value={valor('constancia')} onChange={poner('constancia')} error={err('constancia')} maxLength={255} ayuda="Fecha, medio y cargo o guía." required />
              ) : null}
            </>
          ) : null}

          {confirmarPlantilla ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <span>Ya tienes texto escrito. ¿Deseas reemplazarlo con la plantilla?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmarPlantilla(null)}
                  className="font-medium text-panel-muted hover:underline"
                >
                  Mantener actual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmarPlantilla.tipo === 'propuesta') {
                      setCampos((actual) => ({ ...actual, asunto: confirmarPlantilla.asunto, cuerpo: confirmarPlantilla.cuerpo }));
                    } else {
                      setCampos((actual) => ({ ...actual, respuesta: confirmarPlantilla.texto }));
                    }
                    setConfirmarPlantilla(null);
                  }}
                  className="font-semibold text-academico-700 hover:underline"
                >
                  Reemplazar
                </button>
              </div>
            </div>
          ) : null}

          {!meta.correo_activo && (operacion === 'propuesta' || (operacion === 'respuesta' && valor('canal') === 'correo')) ? (
            <Alerta tipo="aviso">El envío de correos está apagado: la respuesta quedará pendiente y no llegará al consumidor hasta habilitar el correo.</Alerta>
          ) : null}

          {enviaCorreo ? (
            <label className="flex items-start gap-2 text-sm text-panel-text">
              <input type="checkbox" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-panel-border" />
              <span>Confirmo que deseo enviar un correo real al consumidor.</span>
            </label>
          ) : null}
          {err('confirmar_envio') ? <p role="alert" className="text-sm text-estado-error">{err('confirmar_envio')}</p> : null}

          <div className="flex justify-end">
            <Boton tono={tono} type="submit" cargando={enviando}>{ETIQUETAS[operacion]}</Boton>
          </div>
        </div>
      ) : null}
    </form>
  );
}

/** Botón cliente para descargar el PDF oficial de una Hoja de Reclamación. */
export function BotonDescargarPdfHoja({ expedienteId, numero, tono }: { expedienteId: string; numero: string; tono: TonoUi }) {
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  async function bajar() {
    if (cargando) return;
    setCargando(true);
    const resultado = await descargar(`compartido/reclamaciones/${expedienteId}/pdf`, 'GET');
    setCargando(false);
    if (!resultado.ok) mostrar('error', resultado.error.message);
  }

  return (
    <Boton tono={tono} type="button" cargando={cargando} aria-label={`Descargar PDF ${numero}`} icono={<FileDown className="h-4 w-4" aria-hidden="true" />} onClick={() => void bajar()}>
      Descargar PDF
    </Boton>
  );
}

/** Reintento de un envío por correo fallido (solo con `reclamaciones.gestionar`). */
export function BotonReintento({ expedienteId, envioId, correoActivo, tono }: { expedienteId: string; envioId: number; correoActivo: boolean; tono: TonoUi }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function reintentar() {
    setEnviando(true);
    setError(null);
    const cuerpo: Record<string, unknown> = { operacion: 'reintento', envio_id: envioId };
    if (correoActivo) cuerpo.confirmar_envio = confirmar;
    const resultado = await ejecutar<{ message: string }>(`compartido/reclamaciones/${expedienteId}/gestion`, 'POST', cuerpo);
    setEnviando(false);
    if (!resultado.ok) {
      setError(mensajeDe(resultado.error));
      return;
    }
    setAbierto(false);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  return (
    <>
      <Boton tono={tono} variante="secundario" onClick={() => setAbierto(true)}>Reintentar</Boton>
      <Dialogo abierto={abierto} titulo="Reintentar el envío" onCerrar={() => setAbierto(false)} ancho="sm" bloqueado={enviando}>
        <div className="space-y-4 text-sm">
          <p className="text-panel-muted">Se reprogramará el envío con el mismo texto que se guardó.</p>
          {correoActivo ? (
            <label className="flex items-start gap-2 text-panel-text">
              <input type="checkbox" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-panel-border" />
              <span>Confirmo que deseo enviar un correo real al consumidor.</span>
            </label>
          ) : null}
          {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-estado-error">{error}</p> : null}
          <div className="pie-acciones">
            <Boton tono={tono} variante="secundario" onClick={() => setAbierto(false)} disabled={enviando}>Cancelar</Boton>
            <Boton tono={tono} onClick={reintentar} cargando={enviando}>Reintentar envío</Boton>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
