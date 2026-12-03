'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, Ban, FileDown, Mail } from 'lucide-react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { BotonAccionFila, BotonCopiarDato } from '@/components/shared/ui/acciones-celda';
import { errorDeCampo } from '@/lib/panel/cliente';
import { esTextoSeguro } from '@/lib/panel/validacion';

/** Acciones directas por fila de certificado (sin menú de 3 puntos): copiar código, descargar PDF y anular. */
export function AccionesFilaCertificado({
  identificador,
  codigo,
  anulado,
  soloLectura = false,
}: {
  identificador: string;
  codigo: string;
  anulado: boolean;
  soloLectura?: boolean;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, descargar } = useOperacionPanel();
  const puedeAnular = usePuede('certificados.anular') && !soloLectura && !anulado;
  const puedeEnviar = usePuede('certificados.emitir') && !soloLectura && !anulado;

  const [abiertoAnular, setAbiertoAnular] = useState(false);
  const [confirmarCorreo, setConfirmarCorreo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function bajarPdf() {
    setDescargando(true);
    const r = await descargar(`academico/certificados/${encodeURIComponent(identificador)}/pdf`, 'GET');
    setDescargando(false);
    if (!r.ok) mostrar('error', r.error.message);
  }

  async function enviarCorreo() {
    setEnviandoCorreo(true);
    const r = await ejecutar<{ message?: string }>(`academico/certificados/${encodeURIComponent(identificador)}/enviar-correo`, 'POST');
    setEnviandoCorreo(false);
    setConfirmarCorreo(false);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? (r.datos?.message ?? 'El certificado se enviará por correo.') : r.error.message);
    if (r.ok) router.refresh();
  }

  async function anular(e: FormEvent) {
    e.preventDefault();
    const limpio = motivo.trim();
    if (limpio.length < 5 || limpio.length > 300) {
      setError('Indica un motivo de entre 5 y 300 caracteres.');
      return;
    }
    if (!esTextoSeguro(limpio, true)) {
      setError('El motivo contiene caracteres no permitidos.');
      return;
    }
    setEnviando(true);
    setError(null);
    const r = await ejecutar<{ message?: string }>(`academico/certificados/${encodeURIComponent(identificador)}/anular`, 'POST', {
      motivo: motivo.trim(),
    });
    setEnviando(false);
    if (!r.ok) {
      setError(errorDeCampo(r.error, 'motivo') ?? r.error.message);
      return;
    }
    setAbiertoAnular(false);
    setMotivo('');
    mostrar('exito', r.datos?.message || `Certificado ${codigo} anulado.`);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <BotonCopiarDato valor={codigo} etiqueta={`Copiar código ${codigo}`} />
      <BotonAccionFila
        icono={<FileDown className="h-3.5 w-3.5" aria-hidden="true" />}
        etiqueta={`Descargar PDF ${codigo}`}
        soloIcono
        disabled={descargando}
        onClick={bajarPdf}
      />
      {puedeEnviar ? (
        <BotonAccionFila
          icono={<Mail className="h-3.5 w-3.5" aria-hidden="true" />}
          etiqueta={`Enviar por correo ${codigo}`}
          soloIcono
          disabled={enviandoCorreo}
          onClick={() => setConfirmarCorreo(true)}
        />
      ) : null}
      <DialogoConfirmacion
        abierto={confirmarCorreo}
        titulo="Enviar certificado por correo"
        texto={`¿Enviar el certificado ${codigo} al correo registrado del estudiante?`}
        confirmar="Enviar correo"
        cargando={enviandoCorreo}
        onConfirmar={() => void enviarCorreo()}
        onCerrar={() => setConfirmarCorreo(false)}
      />
      {puedeAnular ? (
        <BotonAccionFila
          icono={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
          etiqueta={`Anular ${codigo}`}
          soloIcono
          tono="peligro"
          onClick={() => {
            setError(null);
            setMotivo('');
            setAbiertoAnular(true);
          }}
        />
      ) : null}

      <Dialogo
        abierto={abiertoAnular}
        onCerrar={() => setAbiertoAnular(false)}
        bloqueado={enviando}
        titulo={`Anular certificado ${codigo}`}
        descripcion="La anulación queda registrada en auditoría y el código pasará a figurar como inválido en la verificación pública."
      >
        <form onSubmit={anular} noValidate className="space-y-4">
          <CampoArea
            etiqueta="Motivo de anulación"
            rows={3}
            minLength={5}
            maxLength={300}
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ejemplo: error en el nombre del estudiante o en el curso."
            error={error ?? undefined}
          />
          <div className="pie-acciones">
            <Boton variante="secundario" type="button" onClick={() => setAbiertoAnular(false)} disabled={enviando}>
              Cancelar
            </Boton>
            <Boton variante="peligro" type="submit" cargando={enviando}>
              Anular certificado
            </Boton>
          </div>
        </form>
      </Dialogo>
    </div>
  );
}

interface ResultadoLote {
  emitidos: number;
  ya_emitidos: number;
  omitidos: number;
  omitidos_por_deuda: number;
  omitidos_sin_cobro: number;
  detalle_omitidos: { matricula_id: number; estudiante: string; motivo: string }[];
}

/** Botón para emitir en lote todos los certificados elegibles de una edición. */
export function BotonEmitirLoteCertificados({
  convocatoriaId,
  codigoEdicion,
}: {
  convocatoriaId: string;
  codigoEdicion: string;
}) {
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
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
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
      <Boton
        variante="primario"
        icono={<Award className="h-4 w-4" aria-hidden="true" />}
        onClick={() => setConfirmar(true)}
        cargando={ocupado}
      >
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
          <Boton variante="secundario" onClick={() => setConfirmar(false)} disabled={ocupado}>Cancelar</Boton>
          <Boton cargando={ocupado} icono={<Award className="h-4 w-4" aria-hidden="true" />} onClick={() => void emitirLote()}>
            Confirmar emisión
          </Boton>
        </div>
      </Dialogo>
      <Dialogo
        abierto={omisiones !== null}
        onCerrar={() => setOmisiones(null)}
        lado="centro"
        ancho="xl"
        titulo="Matrículas sin certificado"
        descripcion={
          omisiones
            ? `Quedaron fuera ${omisiones.omitidos}: ${omisiones.omitidos_por_deuda} con saldo pendiente y ${omisiones.omitidos_sin_cobro} sin cobro registrado. Un administrador puede emitirlos uno por uno con un motivo.`
            : undefined
        }
      >
        <div className="space-y-4">
          <ul className="divide-y divide-panel-border rounded-xl border border-panel-border text-sm">
            {(omisiones?.detalle_omitidos ?? []).map((o) => (
              <li key={o.matricula_id} className="px-4 py-3">
                <Link href={`/admin/academico/matriculas/${o.matricula_id}`} className="font-semibold text-academico-700 hover:underline">
                  {o.estudiante || `Matrícula #${o.matricula_id}`}
                </Link>
                <p className="text-panel-muted">{o.motivo}</p>
              </li>
            ))}
          </ul>
          {omisiones && omisiones.omitidos > omisiones.detalle_omitidos.length ? (
            <p className="text-sm text-panel-muted">Se muestran las primeras {omisiones.detalle_omitidos.length}.</p>
          ) : null}
          <div className="pie-acciones">
            <Boton variante="secundario" type="button" onClick={() => setOmisiones(null)}>Cerrar</Boton>
          </div>
        </div>
      </Dialogo>
    </>
  );
}

/** Botón directo para emitir un certificado individual desde la ficha de una matrícula. */
export function BotonEmitirCertificadoMatricula({ matriculaId }: { matriculaId: number }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEmitir = usePuede('certificados.emitir');
  const [ocupado, setOcupado] = useState(false);
  const [bloqueos, setBloqueos] = useState<{ codigo: string; mensaje: string }[] | null>(null);
  const [puedeExcepcion, setPuedeExcepcion] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!puedeEmitir) return null;

  async function emitir(motivoExcepcion?: string) {
    setOcupado(true);
    setError(null);
    const r = await ejecutar<{ message?: string }>(`academico/matriculas/${matriculaId}/certificado`, 'POST', motivoExcepcion ? { motivo_excepcion: motivoExcepcion } : {});
    setOcupado(false);
    if (!r.ok) {
      const detalle = errorDeCampo(r.error, 'motivo_excepcion') ?? r.error.message;
      if (bloqueos) setError(detalle);
      else mostrar('error', detalle);
      return;
    }
    setBloqueos(null);
    mostrar('exito', r.datos?.message || 'Certificado emitido correctamente.');
    router.refresh();
  }

  // Antes de emitir se consultan los requisitos: si hay bloqueos (edición, cobro o deuda) se advierten; solo admin puede seguir con motivo.
  async function revisar() {
    setOcupado(true);
    const r = await ejecutar<{ data: { elegible: boolean; certificado_vigente?: { codigo: string } | null; bloqueos: { codigo: string; mensaje: string }[]; puede_excepcion: boolean } }>(`academico/matriculas/${matriculaId}/certificado/elegibilidad`, 'GET');
    setOcupado(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    if (r.datos.data.certificado_vigente) {
      mostrar('aviso', `Esta matrícula ya tiene el certificado vigente ${r.datos.data.certificado_vigente.codigo}.`);
      return;
    }
    if (r.datos.data.bloqueos.length === 0) {
      await emitir();
      return;
    }
    setMotivo('');
    setError(null);
    setPuedeExcepcion(r.datos.data.puede_excepcion);
    setBloqueos(r.datos.data.bloqueos);
  }

  return (
    <>
      <Boton variante="secundario" icono={<Award className="h-4 w-4" aria-hidden="true" />} onClick={() => void revisar()} cargando={ocupado && bloqueos === null}>
        Emitir certificado
      </Boton>
      <Dialogo
        abierto={bloqueos !== null}
        onCerrar={() => setBloqueos(null)}
        titulo="Esta matrícula no cumple los requisitos"
        descripcion={puedeExcepcion ? 'Puedes emitir igualmente como administrador indicando un motivo; quedará registrado.' : 'Solo un administrador puede emitir con una excepción.'}
        bloqueado={ocupado}
      >
        <div className="space-y-4">
          <ul className="list-disc space-y-1 pl-5 text-sm text-panel-text">
            {(bloqueos ?? []).map((b) => (
              <li key={b.codigo}>{b.mensaje}</li>
            ))}
          </ul>
          {puedeExcepcion ? (
            <>
              <CampoArea etiqueta="Motivo de la excepción" rows={3} minLength={5} maxLength={300} required value={motivo} onChange={(e) => setMotivo(e.target.value)} error={error ?? undefined} />
              <div className="pie-acciones">
                <Boton variante="secundario" type="button" onClick={() => setBloqueos(null)} disabled={ocupado}>Cancelar</Boton>
                <Boton
                  variante="peligro"
                  type="button"
                  cargando={ocupado}
                  onClick={() => {
                    const limpio = motivo.trim();
                    if (limpio.length < 5 || limpio.length > 300) {
                      setError('Indica un motivo de entre 5 y 300 caracteres.');
                      return;
                    }
                    if (!esTextoSeguro(limpio, true)) {
                      setError('El motivo contiene caracteres no permitidos.');
                      return;
                    }
                    void emitir(limpio);
                  }}
                >
                  Emitir con excepción
                </Boton>
              </div>
            </>
          ) : (
            <div className="pie-acciones">
              <Boton variante="secundario" type="button" onClick={() => setBloqueos(null)}>Entendido</Boton>
            </div>
          )}
        </div>
      </Dialogo>
    </>
  );
}
