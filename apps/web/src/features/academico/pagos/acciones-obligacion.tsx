'use client';

import { Ban, Check, Copy, MessageCircle, Plus, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { usePuede, useSesionPanel } from '@/components/shared/sesion-panel-contexto';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { useMutacion } from '@/components/panel/use-mutacion';
import { Button } from '@/components/ui/button';
import type { ObligacionDetalle, TransaccionPagoVista } from '@/features/academico/tipos';
import { deCentimos, esPositivo, fecha, moneda } from '@/lib/panel/formato';
import { ROL_ADMIN, requiereCaptura } from '@/lib/panel/reglas';
import { copiarAlPortapapeles, enlaceWaMe, mensajeRecordatorioCuota } from '@/lib/panel/whatsapp-plantillas';
import { AvisoCapturaRepetida, ComprobanteTransaccion } from './comprobante';
import { DESCRIPCION_MOTIVO, type Motivo } from './esquemas';
import { FormularioMotivo } from './formulario-motivo';
import { FormularioPago, saldoDisponibleCentimos } from './formulario-pago';

const rutaTransaccion = (t: TransaccionPagoVista, accion: string) => `academico/pagos/transacciones/${t.identificador}/${accion}`;

/** Registrar pago, confirmar/rechazar/reversar transacciones y anular la obligación. Laravel decide y valida todo. */
export function AccionesObligacion({ obligacion: o }: { obligacion: ObligacionDetalle }) {
  const esAdmin = useSesionPanel().roles.includes(ROL_ADMIN);
  const puedeRegistrar = usePuede('pagos.registrar');
  const puedeConfirmar = usePuede('pagos.confirmar');
  const puedePlanificar = usePuede('pagos.planificar');
  const disponible = saldoDisponibleCentimos(o);
  const tienePagosActivos = esPositivo(o.pagado) || esPositivo(o.pendiente_confirmar);
  const vigente = o.estado !== 'anulada';
  const [pago, setPago] = useState(false);
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Antes de confirmar, quien lo hace comprueba en su app (Yape o banco) que la operación existe: una captura puede estar editada.
  const [porVerificar, setPorVerificar] = useState<TransaccionPagoVista | null>(null);

  return (
    <div className="space-y-4">
      {vigente ? (
        <div className="flex flex-wrap gap-2">
          {puedeRegistrar && disponible > 0 ? (
            <Boton icono={<Plus aria-hidden="true" />} onClick={() => setPago(true)}>
              Registrar pago
            </Boton>
          ) : null}
          {esPositivo(o.saldo) ? <RecordatorioPago obligacion={o} /> : null}
          {puedePlanificar ? (
            <Boton
              variante="secundario"
              disabled={tienePagosActivos}
              title={tienePagosActivos ? 'No se puede anular una obligación con pagos confirmados o por confirmar.' : undefined}
              icono={<Ban aria-hidden="true" />}
              onClick={() =>
                setMotivo({ tipo: 'anular', destino: `academico/pagos/obligaciones/${o.identificador}/anular`, titulo: 'Anular obligación', boton: 'Anular obligación' })
              }
            >
              Anular obligación
            </Boton>
          ) : null}
        </div>
      ) : null}

      {o.transacciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>
      ) : (
        <ul className="divide-y divide-border rounded-card border border-border bg-card" aria-label="Pagos registrados">
          {o.transacciones.map((t) => (
            <FilaTransaccion key={t.identificador} transaccion={t} vigente={vigente} esAdmin={esAdmin} onMotivo={setMotivo} onVerificar={setPorVerificar} />
          ))}
        </ul>
      )}

      <Dialogo
        abierto={pago}
        lado="centro"
        ancho="xl"
        titulo="Registrar pago"
        descripcion={`Saldo disponible ${moneda(deCentimos(disponible))}`}
        onCerrar={() => setPago(false)}
        bloqueado={ocupado}
      >
        {pago ? <FormularioPago obligacion={o} puedeConfirmar={puedeConfirmar && esAdmin} onOcupado={setOcupado} onCerrar={() => setPago(false)} /> : null}
      </Dialogo>
      <VerificarPago transaccion={porVerificar} onCerrar={() => setPorVerificar(null)} />
      <Dialogo
        abierto={motivo !== null}
        titulo={motivo?.titulo ?? ''}
        descripcion={motivo ? DESCRIPCION_MOTIVO[motivo.tipo] : undefined}
        onCerrar={() => setMotivo(null)}
        bloqueado={ocupado}
      >
        {motivo ? <FormularioMotivo motivo={motivo} onOcupado={setOcupado} onCerrar={() => setMotivo(null)} /> : null}
      </Dialogo>
    </div>
  );
}

/** Copiar el recordatorio de pago y, si hay teléfono, abrir WhatsApp con él. */
function RecordatorioPago({ obligacion: o }: { obligacion: ObligacionDetalle }) {
  const { mostrar } = useAvisos();
  const texto = mensajeRecordatorioCuota({
    estudiante: o.estudiante.nombre,
    curso: o.concepto,
    saldo: o.saldo,
    vence: o.proxima_cuota ? fecha(o.proxima_cuota.vence) : null,
  });
  const urlWa = enlaceWaMe(o.estudiante.telefono, texto);
  return (
    <>
      <Boton
        variante="fantasma"
        icono={<Copy aria-hidden="true" />}
        onClick={async () => {
          const ok = await copiarAlPortapapeles(texto);
          mostrar(ok ? 'exito' : 'error', ok ? 'Recordatorio de pago copiado para WhatsApp.' : 'No se pudo copiar.');
        }}
      >
        Copiar recordatorio
      </Boton>
      {urlWa ? (
        <Button variant="outline" asChild>
          <a href={urlWa} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" className="text-success-fg" />
            Recordar por WhatsApp
          </a>
        </Button>
      ) : null}
    </>
  );
}

function FilaTransaccion({
  transaccion: t,
  vigente,
  esAdmin,
  onMotivo,
  onVerificar,
}: {
  transaccion: TransaccionPagoVista;
  vigente: boolean;
  esAdmin: boolean;
  onMotivo: (m: Motivo) => void;
  onVerificar: (t: TransaccionPagoVista) => void;
}) {
  const puedeRegistrar = usePuede('pagos.registrar');
  const puedeConfirmar = usePuede('pagos.confirmar');
  const puedeReversar = usePuede('pagos.reversar');
  const esPago = t.tipo === 'pago';
  const porConfirmar = esPago && t.estado === 'pendiente' && puedeConfirmar && vigente;
  const reversable = esPago && t.estado === 'confirmada' && !t.revertida && puedeReversar;

  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-foreground">
          {esPago ? 'Pago ' : 'Reverso '}
          <span className="tabular">{moneda(t.monto)}</span> · {t.metodo} · <span className="tabular">{fecha(t.fecha_pago)}</span>
        </p>
        <div className="flex gap-1">
          <EtiquetaEstado dominio="transaccion" valor={t.estado} />
          {t.revertida ? <EtiquetaTono tono="neutro" texto="Revertido" /> : null}
        </div>
      </div>
      {t.referencia ? (
        <p className="text-sm text-muted-foreground">
          Referencia: <span className="font-panel-mono">{t.referencia}</span>
        </p>
      ) : null}
      {t.motivo ? <p className="text-sm text-muted-foreground">Motivo: {t.motivo}</p> : null}
      {esPago && t.estado !== 'rechazada' && t.imagen_repetida ? <AvisoCapturaRepetida repetida={t.imagen_repetida} /> : null}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {esPago ? <ComprobanteTransaccion transaccion={t} puedeAdjuntar={t.estado === 'pendiente' && puedeRegistrar && vigente} /> : null}
        {porConfirmar ? (
          <>
            <BotonConfirmarPago transaccion={t} esAdmin={esAdmin} onVerificar={onVerificar} />
            <Boton
              variante="fantasma"
              icono={<X aria-hidden="true" />}
              onClick={() => onMotivo({ tipo: 'rechazar', destino: rutaTransaccion(t, 'rechazar'), titulo: 'Rechazar pago', boton: 'Rechazar' })}
            >
              Rechazar
            </Boton>
          </>
        ) : null}
        {reversable ? <BotonReverso transaccion={t} onMotivo={onMotivo} /> : null}
      </div>
    </li>
  );
}

/** Confirmar exige otra persona (salvo administración) y, para Yape y Plin, la captura adjunta. */
function BotonConfirmarPago({ transaccion: t, esAdmin, onVerificar }: { transaccion: TransaccionPagoVista; esAdmin: boolean; onVerificar: (t: TransaccionPagoVista) => void }) {
  const faltaCaptura = requiereCaptura(t.metodo_codigo ?? t.metodo) && !t.tiene_comprobante;
  const mismoAutor = !esAdmin && t.registrado_por_yo === true;
  const motivo = mismoAutor
    ? 'Quien registra un pago no puede confirmarlo (requiere otra persona o administrador).'
    : faltaCaptura
      ? 'Adjunta primero la captura del comprobante'
      : undefined;
  return (
    <Boton variante="fantasma" disabled={motivo !== undefined} title={motivo} icono={<Check aria-hidden="true" />} onClick={() => onVerificar(t)}>
      Confirmar
    </Boton>
  );
}

/** Desde el umbral, el reverso necesita la aprobación de Gerencia: primero se solicita; cuando la aprueban, se reversa. */
function BotonReverso({ transaccion: t, onMotivo }: { transaccion: TransaccionPagoVista; onMotivo: (m: Motivo) => void }) {
  if (t.reverso_aprobacion === 'pendiente') {
    return (
      <Boton variante="fantasma" disabled icono={<Undo2 aria-hidden="true" />} title="Gerencia aún no resuelve la solicitud (Aprobaciones)">
        Aprobación pendiente
      </Boton>
    );
  }
  const solicitar = t.reverso_aprobacion === 'ninguna' || t.reverso_aprobacion === 'rechazado';
  return (
    <Boton
      variante="fantasma"
      icono={<Undo2 aria-hidden="true" />}
      onClick={() =>
        onMotivo(
          solicitar
            ? { tipo: 'solicitar_reverso', destino: rutaTransaccion(t, 'reversar/solicitar'), titulo: 'Solicitar aprobación del reverso', boton: 'Solicitar aprobación' }
            : { tipo: 'reversar', destino: rutaTransaccion(t, 'reversar'), titulo: 'Reversar pago', boton: 'Reversar' },
        )
      }
    >
      {solicitar ? 'Solicitar reverso' : 'Reversar'}
    </Boton>
  );
}

/** Paso previo a confirmar: recuerda comprobar la operación en la app, no solo en la captura. */
function VerificarPago({ transaccion: t, onCerrar }: { transaccion: TransaccionPagoVista | null; onCerrar: () => void }) {
  const { mutar, pendiente } = useMutacion();

  async function confirmar(transaccion: TransaccionPagoVista) {
    const r = await mutar<{ message: string }>({ destino: rutaTransaccion(transaccion, 'confirmar'), cuerpo: {}, exito: (d) => d.message });
    if (r.ok) onCerrar();
  }

  return (
    <Dialogo abierto={t !== null} titulo="Antes de confirmar" descripcion="Comprueba el pago en tu app, no solo en la captura." onCerrar={onCerrar} bloqueado={pendiente}>
      {t ? (
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Abre tu app de Yape (o la del banco) y comprueba que existe una operación
            {t.referencia ? (
              <>
                {' '}con código <strong className="font-panel-mono">{t.referencia}</strong>
              </>
            ) : null}{' '}
            por <strong className="tabular">{moneda(t.monto)}</strong> del {fecha(t.fecha_pago)}. Una captura puede estar editada; confirma solo si el dinero ya está en
            tu cuenta.
          </p>
          {t.imagen_repetida ? <AvisoCapturaRepetida repetida={t.imagen_repetida} /> : null}
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={onCerrar} disabled={pendiente}>
              Volver
            </Boton>
            <Boton cargando={pendiente} icono={<Check aria-hidden="true" />} onClick={() => void confirmar(t)}>
              Ya lo verifiqué: confirmar
            </Boton>
          </div>
        </div>
      ) : null}
    </Dialogo>
  );
}
