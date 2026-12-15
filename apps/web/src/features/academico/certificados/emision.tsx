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
}

/**
 * Emite el certificado de una matrícula (desde la ficha del estudiante o de la matrícula). Antes consulta los
 * requisitos: si hay bloqueos (convocatoria, cobro o deuda) los explica, y solo un administrador puede seguir
 * indicando un motivo.
 */
export function BotonEmitirCertificadoMatricula({
  matriculaId,
  tamano = 'default',
  fallback = null,
}: {
  matriculaId: number;
  tamano?: 'default' | 'sm' | 'xs';
  fallback?: ReactNode;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEmitir = usePuede('certificados.emitir');
  const [revisando, setRevisando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [emitiendo, setEmitiendo] = useState(false);
  const [bloqueos, setBloqueos] = useState<Pick<Elegibilidad, 'bloqueos' | 'puede_excepcion'> | null>(null);

  if (!puedeEmitir) return fallback;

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
    const { certificado_vigente, bloqueos: lista, puede_excepcion } = r.datos.data;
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

  return (
    <>
      <Boton variante="secundario" tamano={tamano} icono={<Award className="size-4" aria-hidden="true" />} onClick={() => void revisar()} cargando={revisando}>
        Emitir certificado
      </Boton>
      <DialogoConfirmacion
        abierto={confirmando}
        titulo="¿Emitir el certificado?"
        texto={<p>{`Se emitirá el certificado de la matrícula #${matriculaId} con un código único que no se reutiliza. No se envía ningún correo.`}</p>}
        confirmar="Emitir certificado"
        cargando={emitiendo}
        onConfirmar={() => void emitir()}
        onCerrar={() => setConfirmando(false)}
      />
      {bloqueos ? (
        <DialogoBloqueos ruta={ruta} bloqueos={bloqueos.bloqueos} puedeExcepcion={bloqueos.puede_excepcion} onEmitido={emitido} onCerrar={() => setBloqueos(null)} />
      ) : null}
    </>
  );
}

function DialogoBloqueos({
  ruta,
  bloqueos,
  puedeExcepcion,
  onEmitido,
  onCerrar,
}: {
  ruta: string;
  bloqueos: Elegibilidad['bloqueos'];
  puedeExcepcion: boolean;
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
