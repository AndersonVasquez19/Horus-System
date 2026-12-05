'use client';

import { useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import { Button } from '@/components/ui/button';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import { hoyLima } from '@/lib/panel/formato';
import { FECHA_MINIMA } from '@/lib/panel/reglas';
import {
  crearEsquemaAceptacion,
  crearEsquemaPropuesta,
  crearEsquemaRechazo,
  crearEsquemaRespuesta,
  esquemaNota,
  esquemaResponsable,
  esquemaTipo,
  LIMITES_GESTION as L,
  respuestaEnviaCorreo,
} from '../esquemas';
import { PLANTILLAS_PROPUESTA, PLANTILLAS_RESPUESTA } from '../plantillas';

export type { OperacionGestion } from './operaciones';
import type { OperacionGestion } from './operaciones';

export interface PropsFormulario {
  expediente: ExpedienteReclamacion;
  meta: MetaExpediente;
  /** Tras una operación correcta, con el mensaje de Laravel. */
  onHecho: (mensaje: string) => void;
}

const CANALES: Record<'correo' | 'carta', string> = { correo: 'Correo electrónico', carta: 'Carta' };
const MENSAJE_CORREO_APAGADO = 'El envío de correos está apagado: la respuesta quedará pendiente y no llegará al consumidor hasta habilitar el correo.';

/** Envía una operación de gestión: el cuerpo lleva siempre `operacion` y los campos ya recortados. */
function useEnviarGestion(expediente: ExpedienteReclamacion, operacion: OperacionGestion) {
  const { ejecutar } = useOperacionPanel();
  return (campos: Record<string, unknown>) => ejecutar<{ message: string }>(`compartido/reclamaciones/${expediente.id}/gestion`, 'POST', { operacion, ...campos });
}

function Envio({ texto, guardando }: { texto: string; guardando: boolean }) {
  return (
    <div className="flex justify-end">
      <Boton type="submit" cargando={guardando}>
        {texto}
      </Boton>
    </div>
  );
}

function ErrorGeneral({ f }: { f: { errorGeneral: string | null } }) {
  return f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null;
}

/**
 * Botones de plantilla. Si ya hay texto distinto, pide confirmación en línea antes de reemplazarlo.
 */
function Plantillas<P extends { etiqueta: string }>({ titulo, plantillas, hayTexto, aplicar }: { titulo: string; plantillas: readonly P[]; hayTexto: (p: P) => boolean; aplicar: (p: P) => void }) {
  const [pendiente, setPendiente] = useState<P | null>(null);
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <div className="flex flex-wrap gap-1.5">
        {plantillas.map((p) => (
          <Button key={p.etiqueta} type="button" variant="outline" size="xs" onClick={() => (hayTexto(p) ? setPendiente(p) : aplicar(p))}>
            {p.etiqueta}
          </Button>
        ))}
      </div>
      {pendiente ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg">
          <span>Ya tienes texto escrito. ¿Reemplazarlo con «{pendiente.etiqueta}»?</span>
          <span className="flex gap-1">
            <Button type="button" variant="ghost" size="xs" onClick={() => setPendiente(null)}>
              Mantener el actual
            </Button>
            <Button
              type="button"
              size="xs"
              onClick={() => {
                aplicar(pendiente);
                setPendiente(null);
              }}
            >
              Reemplazar
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function FormularioResponsable({ expediente, meta, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'responsable');
  const f = useFormularioPanel({
    esquema: esquemaResponsable,
    valores: { responsable_id: String(expediente.responsable?.id ?? '') },
    enviar: (d) => enviar({ responsable_id: d.responsable_id === '' ? null : Number(d.responsable_id) }),
    onExito: (r) => onHecho(r.message),
  });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <CampoSeleccion
        etiqueta="Responsable"
        opciones={{ '': 'Sin asignar', ...Object.fromEntries(meta.responsables.map((u) => [String(u.id), u.name])) }}
        {...f.registro('responsable_id')}
        error={f.error('responsable_id')}
      />
      <Envio texto="Asignar responsable" guardando={f.guardando} />
    </form>
  );
}

export function FormularioTipo({ expediente, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'tipo');
  const f = useFormularioPanel({ esquema: esquemaTipo, valores: { tipo: expediente.tipo }, enviar: (d) => enviar(d), onExito: (r) => onHecho(r.message) });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <CampoSeleccion etiqueta="Tipo de registro" opciones={{ reclamo: 'Reclamo', queja: 'Queja' }} {...f.registro('tipo')} error={f.error('tipo')} />
      <Envio texto="Reclasificar tipo" guardando={f.guardando} />
    </form>
  );
}

export function FormularioNota({ expediente, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'nota');
  const f = useFormularioPanel({ esquema: esquemaNota, valores: { nota: '' }, enviar: (d) => enviar({ nota: d.nota.trim() }), onExito: (r) => onHecho(r.message) });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <CampoArea etiqueta="Nota interna" maxLength={L.nota} rows={3} required {...f.registro('nota')} error={f.error('nota')} />
      <Envio texto="Agregar nota interna" guardando={f.guardando} />
    </form>
  );
}

export function FormularioPropuesta({ expediente, meta, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'propuesta');
  const f = useFormularioPanel({
    esquema: crearEsquemaPropuesta(meta.correo_activo),
    valores: { asunto: '', cuerpo: '', confirmar_envio: false },
    enviar: (d) => enviar({ asunto: d.asunto.trim(), cuerpo: d.cuerpo.trim(), ...(meta.correo_activo ? { confirmar_envio: d.confirmar_envio } : {}) }),
    onExito: (r) => onHecho(r.message),
  });
  const { getValues, setValue } = f.form;
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <Plantillas
        titulo="Plantillas rápidas"
        plantillas={PLANTILLAS_PROPUESTA}
        hayTexto={(p) => {
          const { asunto, cuerpo } = getValues();
          return (asunto.trim() !== '' || cuerpo.trim() !== '') && (asunto !== p.asunto || cuerpo !== p.cuerpo);
        }}
        aplicar={(p) => {
          setValue('asunto', p.asunto, { shouldDirty: true });
          setValue('cuerpo', p.cuerpo, { shouldDirty: true });
        }}
      />
      <Campo etiqueta="Asunto" maxLength={L.asunto} required {...f.registro('asunto')} error={f.error('asunto')} />
      <CampoArea etiqueta="Texto de la propuesta" maxLength={L.cuerpo} rows={6} required {...f.registro('cuerpo')} error={f.error('cuerpo')} />
      {meta.correo_activo ? <ConfirmarEnvio f={f} /> : <Alerta tipo="aviso">{MENSAJE_CORREO_APAGADO}</Alerta>}
      <Envio texto="Enviar propuesta" guardando={f.guardando} />
    </form>
  );
}

export function FormularioRechazo({ expediente, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'rechazo');
  const hoy = hoyLima();
  const f = useFormularioPanel({
    esquema: crearEsquemaRechazo(hoy),
    valores: { fecha_recepcion: '', nota: '' },
    enviar: (d) => enviar({ fecha_recepcion: d.fecha_recepcion.trim(), ...(d.nota.trim() !== '' ? { nota: d.nota.trim() } : {}) }),
    onExito: (r) => onHecho(r.message),
  });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <Campo etiqueta="Fecha de recepción del rechazo" type="date" min={FECHA_MINIMA} max={hoy} required {...f.registro('fecha_recepcion')} error={f.error('fecha_recepcion')} />
      <CampoArea etiqueta="Nota (opcional)" maxLength={L.nota} rows={3} {...f.registro('nota')} error={f.error('nota')} />
      <Envio texto="Registrar rechazo" guardando={f.guardando} />
    </form>
  );
}

export function FormularioAceptacion({ expediente, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'aceptacion');
  const hoy = hoyLima();
  const f = useFormularioPanel({
    esquema: crearEsquemaAceptacion(hoy),
    valores: { fecha_recepcion: '', medio: 'correo' as const, constancia: '' },
    enviar: (d) => enviar({ fecha_recepcion: d.fecha_recepcion.trim(), medio: d.medio, constancia: d.constancia.trim() }),
    onExito: (r) => onHecho(r.message),
  });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <Campo etiqueta="Fecha de recepción de la aceptación" type="date" min={FECHA_MINIMA} max={hoy} required {...f.registro('fecha_recepcion')} error={f.error('fecha_recepcion')} />
      <CampoSeleccion etiqueta="Medio" opciones={{ correo: 'Correo', otro: 'Otro' }} {...f.registro('medio')} error={f.error('medio')} />
      <CampoArea etiqueta="Constancia" maxLength={L.constancia} rows={3} required {...f.registro('constancia')} error={f.error('constancia')} />
      <Envio texto="Registrar aceptación" guardando={f.guardando} />
    </form>
  );
}

export function FormularioRespuesta({ expediente, meta, onHecho }: PropsFormulario) {
  const enviar = useEnviarGestion(expediente, 'respuesta');
  const f = useFormularioPanel({
    esquema: crearEsquemaRespuesta(meta.correo_activo),
    valores: { canal: meta.canales_respuesta[0] ?? 'carta', respuesta: '', constancia: '', confirmar_envio: false },
    enviar: (d) =>
      enviar({
        canal: d.canal,
        respuesta: d.respuesta.trim(),
        ...(d.constancia.trim() !== '' ? { constancia: d.constancia.trim() } : {}),
        ...(respuestaEnviaCorreo(meta.correo_activo, d.canal) ? { confirmar_envio: d.confirmar_envio } : {}),
      }),
    onExito: (r) => onHecho(r.message),
  });
  const canal = f.form.watch('canal');
  const { getValues, setValue } = f.form;
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      <ErrorGeneral f={f} />
      <CampoSeleccion etiqueta="Canal" opciones={Object.fromEntries(meta.canales_respuesta.map((c) => [c, CANALES[c]]))} {...f.registro('canal')} error={f.error('canal')} />
      <Plantillas
        titulo="Plantillas de respuesta (completa lo que está entre corchetes)"
        plantillas={PLANTILLAS_RESPUESTA}
        hayTexto={(p) => getValues('respuesta').trim() !== '' && getValues('respuesta') !== p.texto}
        aplicar={(p) => setValue('respuesta', p.texto, { shouldDirty: true })}
      />
      <CampoArea etiqueta="Respuesta formal" maxLength={L.respuesta} rows={6} required {...f.registro('respuesta')} error={f.error('respuesta')} />
      {canal === 'carta' ? (
        <Campo etiqueta="Constancia de la carta" maxLength={L.constanciaCarta} ayuda="Fecha, medio y cargo o guía." required {...f.registro('constancia')} error={f.error('constancia')} />
      ) : null}
      {canal === 'correo' ? meta.correo_activo ? <ConfirmarEnvio f={f} /> : <Alerta tipo="aviso">{MENSAJE_CORREO_APAGADO}</Alerta> : null}
      <Envio texto="Emitir respuesta formal" guardando={f.guardando} />
    </form>
  );
}

/** Casilla obligatoria antes de que salga un correo real al consumidor. */
function ConfirmarEnvio({ f }: { f: { registro: (n: 'confirmar_envio') => object; error: (n: 'confirmar_envio') => string | undefined } }) {
  const error = f.error('confirmar_envio');
  return (
    <div>
      <Casilla etiqueta="Confirmo que deseo enviar un correo real al consumidor." aria-invalid={error ? true : undefined} {...f.registro('confirmar_envio')} />
      {error ? (
        <p role="alert" className="mt-1 text-sm text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
