'use client';

import { Award } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { LONGITUD } from '@/lib/panel/reglas';
import { esquemaExcepcion } from './esquemas';

interface Elegibilidad {
  elegible: boolean;
  certificado_vigente?: string | null;
  bloqueos: { codigo: string; mensaje: string }[];
  puede_excepcion: boolean;
  /** Qué pasa con el correo al emitir: envío automático activo y dirección enmascarada del estudiante. */
  correo?: { automatico: boolean; destino: string | null };
}

/** Texto del diálogo según la configuración: nunca promete algo distinto de lo que hará Laravel. */
function textoCorreo(correo: Elegibilidad['correo']): string {
  if (!correo?.automatico) return 'No se envía ningún correo; puedes enviarlo después desde Certificados.';
  if (correo.destino) return `Al emitirlo se enviará automáticamente al correo del estudiante (${correo.destino}).`;
  return 'El estudiante no tiene un correo válido: no se enviará ningún correo.';
}

/**
 * Lógica de emisión de un certificado desde una matrícula: consulta los requisitos y, si hay bloqueos (convocatoria, cobro
 * o deuda), los explica; solo un administrador puede seguir indicando un motivo. Devuelve `revisar` (lo dispara el botón o
 * un elemento de menú) y `dialogos`, que el llamador debe renderizar.
 */
export function useEmisionCertificado(matriculaId: number) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puede = usePuede('certificados.emitir');
  const [revisando, setRevisando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [emitiendo, setEmitiendo] = useState(false);
  const [bloqueos, setBloqueos] = useState<Pick<Elegibilidad, 'bloqueos' | 'puede_excepcion'> | null>(null);
  const [correo, setCorreo] = useState<Elegibilidad['correo']>(undefined);

  const ruta = `academico/matriculas/${matriculaId}/certificado`;

  function emitido(mensaje?: string) {
    setBloqueos(null);
    mostrar('exito', mensaje || 'Certificado emitido correctamente.');
    router.refresh();
  }

  async function emitir() {
    setEmitiendo(true);
    const emision = await ejecutar<{ message?: string }>(ruta, 'POST', {});
    setEmitiendo(false);
    setConfirmando(false);
    if (!emision.ok) return mostrar('error', emision.error.message);
    emitido(emision.datos?.message);
  }

  async function revisar() {
    setRevisando(true);
    const r = await ejecutar<{ data: Elegibilidad }>(`${ruta}/elegibilidad`, 'GET');
    if (!r.ok) {
      setRevisando(false);
      return mostrar('error', r.error.message);
    }
    const { certificado_vigente, bloqueos: lista, puede_excepcion, correo: avisoCorreo } = r.datos.data;
    setCorreo(avisoCorreo);
    if (certificado_vigente) {
      setRevisando(false);
      return mostrar('aviso', `Esta matrícula ya tiene el certificado vigente ${certificado_vigente}.`);
    }
    if (lista.length > 0) {
      setRevisando(false);
      return setBloqueos({ bloqueos: lista, puede_excepcion });
    }
    setRevisando(false);
    setConfirmando(true);
  }

  const dialogos = (
    <>
      <DialogoConfirmacion
        abierto={confirmando}
        titulo="¿Emitir el certificado?"
        texto={<p>{`Se emitirá el certificado de la matrícula #${matriculaId} con un código único que no se reutiliza. ${textoCorreo(correo)}`}</p>}
        confirmar="Emitir certificado"
        cargando={emitiendo}
        onConfirmar={() => void emitir()}
        onCerrar={() => setConfirmando(false)}
      />
      {bloqueos ? (
        <DialogoBloqueos ruta={ruta} bloqueos={bloqueos.bloqueos} puedeExcepcion={bloqueos.puede_excepcion} correo={correo} onEmitido={emitido} onCerrar={() => setBloqueos(null)} />
      ) : null}
    </>
  );

  return { puede, revisar, revisando, dialogos };
}

/** Botón «Emitir certificado» (ficha del estudiante y de la matrícula). */
export function BotonEmitirCertificadoMatricula({
  matriculaId,
  tamano = 'default',
  fallback = null,
}: {
  matriculaId: number;
  tamano?: 'default' | 'sm' | 'xs';
  fallback?: ReactNode;
}) {
  const { puede, revisar, revisando, dialogos } = useEmisionCertificado(matriculaId);
  if (!puede) return fallback;
  return (
    <>
      <Boton variante="secundario" tamano={tamano} icono={<Award className="size-4" aria-hidden="true" />} onClick={() => void revisar()} cargando={revisando}>
        Emitir certificado
      </Boton>
      {dialogos}
    </>
  );
}

function DialogoBloqueos({
  ruta,
  bloqueos,
  puedeExcepcion,
  correo,
  onEmitido,
  onCerrar,
}: {
  ruta: string;
  bloqueos: Elegibilidad['bloqueos'];
  puedeExcepcion: boolean;
  correo: Elegibilidad['correo'];
  onEmitido: (mensaje?: string) => void;
  onCerrar: () => void;
}) {
  const { ejecutar } = useOperacionPanel();
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaExcepcion,
    valores: { motivo_excepcion: '' },
    onOcupado: setOcupado,
    enviar: (d) => ejecutar<{ message?: string }>(ruta, 'POST', { motivo_excepcion: d.motivo_excepcion }),
    onExito: (r) => onEmitido(r?.message),
  });

  return (
    <Dialogo
      abierto
      onCerrar={onCerrar}
      bloqueado={ocupado}
      titulo="Esta matrícula no cumple los requisitos"
      descripcion={puedeExcepcion ? 'Puedes emitir igualmente como administrador indicando un motivo; quedará registrado.' : 'Solo un administrador puede emitir con una excepción.'}
    >
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          {bloqueos.map((b) => (
            <li key={b.codigo}>{b.mensaje}</li>
          ))}
        </ul>
        {puedeExcepcion ? (
          <>
            {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
            <p className="text-sm text-muted-foreground">{textoCorreo(correo)}</p>
            <CampoArea etiqueta="Motivo de la excepción" rows={3} required maxLength={LONGITUD.motivoCertificado.max} {...f.registro('motivo_excepcion')} error={f.error('motivo_excepcion')} />
            <div className="pie-acciones">
              <Boton variante="secundario" type="button" onClick={onCerrar} disabled={f.guardando}>
                Cancelar
              </Boton>
              <Boton variante="peligro" type="submit" cargando={f.guardando}>
                Emitir con excepción
              </Boton>
            </div>
          </>
        ) : (
          <div className="pie-acciones">
            <Boton variante="secundario" type="button" onClick={onCerrar}>
              Entendido
            </Boton>
          </div>
        )}
      </form>
    </Dialogo>
  );
}
