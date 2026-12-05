'use client';

import { Award } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { LONGITUD } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import { esquemaExcepcion } from './esquemas';

interface ResultadoLote {
  emitidos: number;
  ya_emitidos: number;
  omitidos: number;
  omitidos_por_deuda: number;
  omitidos_sin_cobro: number;
  detalle_omitidos: { matricula_id: number; estudiante: string; motivo: string }[];
}

/** Emite en lote los certificados elegibles de una convocatoria y lista al terminar las matrículas que quedaron fuera. */
export function BotonEmitirLoteCertificados({ convocatoriaId, codigoEdicion }: { convocatoriaId: string; codigoEdicion: string }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEmitir = usePuede('certificados.emitir');
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [omisiones, setOmisiones] = useState<ResultadoLote | null>(null);

  if (!puedeEmitir) return null;

  async function emitirLote() {
    if (ocupado) return;
    setOcupado(true);
    const r = await ejecutar<{ message?: string; data?: ResultadoLote }>(
      `academico/convocatorias/${encodeURIComponent(convocatoriaId)}/certificados/emitir-lote`,
      'POST',
    );
    setOcupado(false);
    setConfirmar(false);
    if (!r.ok) return mostrar('error', r.error.message);
    const d = r.datos?.data;
    const detalle = d
      ? `Emitidos: ${d.emitidos} · Ya emitidos: ${d.ya_emitidos} · Omitidos por requisitos: ${d.omitidos}.`
      : r.datos?.message || `Lote procesado para ${codigoEdicion}.`;
    mostrar(d && d.emitidos > 0 ? 'exito' : 'aviso', detalle);
    if (d && d.omitidos > 0) setOmisiones(d);
    router.refresh();
  }

  return (
    <>
      <Boton variante="primario" icono={<Award className="size-4" aria-hidden="true" />} onClick={() => setConfirmar(true)} cargando={ocupado}>
        Emitir certificados elegibles
      </Boton>
      <Dialogo
        abierto={confirmar}
        onCerrar={() => setConfirmar(false)}
        bloqueado={ocupado}
        titulo="Emitir certificados en lote"
        descripcion={`Se emitirán los certificados de las matrículas de la convocatoria ${codigoEdicion} que tengan el cobro saldado y aún no tengan uno vigente. Las demás se listan al terminar.`}
      >
        <div className="pie-acciones">
          <Boton variante="secundario" onClick={() => setConfirmar(false)} disabled={ocupado}>
            Cancelar
          </Boton>
          <Boton cargando={ocupado} icono={<Award className="size-4" aria-hidden="true" />} onClick={() => void emitirLote()}>
            Confirmar emisión
          </Boton>
        </div>
      </Dialogo>
      <Dialogo
        abierto={omisiones !== null}
        onCerrar={() => setOmisiones(null)}
        ancho="xl"
        titulo="Matrículas sin certificado"
        descripcion={
          omisiones
            ? `Quedaron fuera ${omisiones.omitidos}: ${omisiones.omitidos_por_deuda} con saldo pendiente y ${omisiones.omitidos_sin_cobro} sin cobro registrado. Un administrador puede emitirlos uno por uno con un motivo.`
            : undefined
        }
      >
        <div className="space-y-4">
          <ul className="divide-y divide-border rounded-card border border-border text-sm">
            {(omisiones?.detalle_omitidos ?? []).map((o) => (
              <li key={o.matricula_id} className="px-4 py-3">
                <Link href={rutas.matriculas.detalle(o.matricula_id)} className="font-medium text-foreground hover:text-primary">
                  {o.estudiante || `Matrícula #${o.matricula_id}`}
                </Link>
                <p className="text-muted-foreground">{o.motivo}</p>
              </li>
            ))}
          </ul>
          {omisiones && omisiones.omitidos > omisiones.detalle_omitidos.length ? (
            <p className="text-sm text-muted-foreground">Se muestran las primeras {omisiones.detalle_omitidos.length}.</p>
          ) : null}
          <div className="pie-acciones">
            <Boton variante="secundario" type="button" onClick={() => setOmisiones(null)}>
              Cerrar
            </Boton>
          </div>
        </div>
      </Dialogo>
    </>
  );
}

interface Elegibilidad {
  elegible: boolean;
  certificado_vigente?: { codigo: string } | null;
  bloqueos: { codigo: string; mensaje: string }[];
  puede_excepcion: boolean;
}

/**
 * Emite el certificado de una matrícula. Antes consulta los requisitos: si hay bloqueos (convocatoria, cobro o deuda)
 * los explica, y solo un administrador puede seguir indicando un motivo.
 */
export function BotonEmitirCertificadoMatricula({ matriculaId }: { matriculaId: number }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEmitir = usePuede('certificados.emitir');
  const [revisando, setRevisando] = useState(false);
  const [bloqueos, setBloqueos] = useState<Pick<Elegibilidad, 'bloqueos' | 'puede_excepcion'> | null>(null);

  if (!puedeEmitir) return null;

  const ruta = `academico/matriculas/${matriculaId}/certificado`;

  function emitido(mensaje?: string) {
    setBloqueos(null);
    mostrar('exito', mensaje || 'Certificado emitido correctamente.');
    router.refresh();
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
      return mostrar('aviso', `Esta matrícula ya tiene el certificado vigente ${certificado_vigente.codigo}.`);
    }
    if (lista.length > 0) {
      setRevisando(false);
      return setBloqueos({ bloqueos: lista, puede_excepcion });
    }
    const emision = await ejecutar<{ message?: string }>(ruta, 'POST', {});
    setRevisando(false);
    if (!emision.ok) return mostrar('error', emision.error.message);
    emitido(emision.datos?.message);
  }

  return (
    <>
      <Boton variante="secundario" icono={<Award className="size-4" aria-hidden="true" />} onClick={() => void revisar()} cargando={revisando}>
        Emitir certificado
      </Boton>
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
