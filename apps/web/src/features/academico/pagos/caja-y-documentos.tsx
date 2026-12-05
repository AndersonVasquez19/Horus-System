'use client';

import { Copy, FileText } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { normalizarImporte } from '@/lib/panel/captura';
import { deCentimos, moneda, plural } from '@/lib/panel/formato';
import { LONGITUD } from '@/lib/panel/reglas';
import { copiarAlPortapapeles } from '@/lib/panel/whatsapp-plantillas';
import { cn } from '@/lib/utils';

interface FilaCierreMetodo {
  codigo: string;
  metodo: string;
  cantidad: number;
  cantidad_reversos: number;
  total: string;
}

interface ResumenCaja {
  fecha: string;
  cantidad: number;
  cantidad_reversos: number;
  cobrado: string;
  reversado: string;
  total: string;
  pendientes_por_confirmar: number;
  por_metodo: FilaCierreMetodo[];
  cierre: { total_esperado: string; total_declarado: string; diferencia: string; cerrado_por: string | null } | null;
}

/** Lo contado puede ser negativo (más reversos que pagos en un método). */
const IMPORTE_CON_SIGNO = /^-?\d{1,10}(\.\d{1,2})?$/;
const centimosConSigno = (v: string) => Math.round(Number(v || 0) * 100);

/** Cierre de caja del día (`pagos.cerrar_caja`): muestra lo esperado por método, pide lo contado y exige explicar una diferencia. */
function BotonCerrarCaja() {
  const puede = usePuede('pagos.cerrar_caja');
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmandoCierre, setConfirmandoCierre] = useState(false);
  const [resumen, setResumen] = useState<ResumenCaja | null>(null);
  const [contado, setContado] = useState<Record<string, string>>({});
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!puede) return null;

  async function abrir() {
    setResumen(null);
    setConfirmandoCierre(false);
    setError(null);
    setObservacion('');
    setAbierto(true);
    const r = await ejecutar<{ data: ResumenCaja }>('academico/pagos/caja-diaria/resumen', 'GET');
    if (!r.ok) return setError(r.error.message);
    setResumen(r.datos.data);
    setContado(Object.fromEntries(r.datos.data.por_metodo.map((m) => [m.codigo, m.total])));
  }

  const hayValorInvalido = resumen ? resumen.por_metodo.some((m) => !IMPORTE_CON_SIGNO.test((contado[m.codigo] ?? '').trim())) : false;
  const diferencia = resumen && !hayValorInvalido ? resumen.por_metodo.reduce((t, m) => t + centimosConSigno(contado[m.codigo] ?? '') - centimosConSigno(m.total), 0) : 0;
  const minimoObservacion = LONGITUD.observacionCaja.min;

  function validar(): boolean {
    if (!resumen) return false;
    if (hayValorInvalido) {
      setError('Indica un importe numérico válido (hasta 2 decimales) en cada método.');
      return false;
    }
    if (diferencia !== 0 && observacion.trim().length < minimoObservacion) {
      setError(`Hay diferencia entre lo esperado y lo contado: explica el motivo (mínimo ${minimoObservacion} caracteres).`);
      return false;
    }
    setError(null);
    return true;
  }

  async function cerrar() {
    if (!resumen || !validar()) return;
    setOcupado(true);
    setError(null);
    const r = await ejecutar('academico/pagos/caja-diaria/cierre', 'POST', { fecha: resumen.fecha, declarado: contado, observacion: observacion.trim() || null });
    setOcupado(false);
    if (!r.ok) return setError(r.error.message);
    mostrar('exito', `Caja del ${resumen.fecha} cerrada.`);
    setAbierto(false);
  }

  const editar = (cambio: () => void) => {
    setConfirmandoCierre(false);
    cambio();
  };

  return (
    <>
      <Boton variante="secundario" onClick={() => void abrir()}>
        Cerrar caja
      </Boton>
      <Dialogo
        abierto={abierto}
        lado="derecha"
        titulo="Cierre de caja"
        descripcion="Cuenta lo recibido por método y compáralo con el libro de pagos. El cierre no se puede modificar."
        onCerrar={() => setAbierto(false)}
        bloqueado={ocupado}
      >
        {error ? <Alerta tipo="error">{error}</Alerta> : null}
        {resumen === null ? (
          error ? null : (
            <p className="text-sm text-muted-foreground">Cargando la caja del día…</p>
          )
        ) : resumen.cierre ? (
          <Alerta tipo="aviso">
            La caja del {resumen.fecha} ya fue cerrada{resumen.cierre.cerrado_por ? ` por ${resumen.cierre.cerrado_por}` : ''}: esperado {moneda(resumen.cierre.total_esperado)},
            contado {moneda(resumen.cierre.total_declarado)}, diferencia {moneda(resumen.cierre.diferencia)}.
          </Alerta>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-foreground">
              {resumen.fecha}: {plural(resumen.cantidad, 'pago')} por {moneda(resumen.cobrado)}, {plural(resumen.cantidad_reversos, 'reverso')} por {moneda(resumen.reversado)}.{' '}
              <strong className="tabular">Neto {moneda(resumen.total)}</strong>.
            </p>
            {resumen.pendientes_por_confirmar > 0 ? (
              <Alerta tipo="aviso">
                Hay {plural(resumen.pendientes_por_confirmar, 'pago pendiente', 'pagos pendientes')} de confirmar de este día: no entran en el cierre.
              </Alerta>
            ) : null}
            {resumen.por_metodo.map((m) => (
              <Campo
                key={m.codigo}
                etiqueta={`${m.metodo} contado (esperado ${moneda(m.total)})`}
                type="text"
                inputMode="decimal"
                filtro="decimal_signo"
                maxLength={14}
                value={contado[m.codigo] ?? ''}
                onChange={(e) => editar(() => setContado((c) => ({ ...c, [m.codigo]: normalizarImporte(e.target.value) })))}
              />
            ))}
            <p className={cn('text-sm font-medium tabular', hayValorInvalido || diferencia !== 0 ? 'text-danger-fg' : 'text-foreground')}>
              {hayValorInvalido ? 'Revisa los importes ingresados.' : `Diferencia: ${moneda(deCentimos(diferencia))}`}
            </p>
            <Campo
              etiqueta={diferencia === 0 ? 'Observación (opcional)' : `Motivo de la diferencia (obligatorio, mínimo ${minimoObservacion} caracteres)`}
              value={observacion}
              maxLength={LONGITUD.observacionCaja.max}
              onChange={(e) => editar(() => setObservacion(e.target.value))}
            />
            {confirmandoCierre ? (
              <div className="space-y-3 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg">
                <p className="font-medium">¿Confirmas el cierre definitivo de la caja del {resumen.fecha}? Esta acción no se puede deshacer.</p>
                <div className="flex flex-wrap gap-2">
                  <Boton variante="secundario" onClick={() => setConfirmandoCierre(false)} disabled={ocupado}>
                    Revisar
                  </Boton>
                  <Boton cargando={ocupado} onClick={() => void cerrar()}>
                    Confirmar cierre
                  </Boton>
                </div>
              </div>
            ) : (
              <Boton onClick={() => validar() && setConfirmandoCierre(true)}>Cerrar la caja</Boton>
            )}
          </div>
        )}
      </Dialogo>
    </>
  );
}

/** Caja diaria y exportación de pagos a Excel (solo con `pagos.ver` / `pagos.exportar`). */
export function BotonExportarPagos({ filtros = '' }: { filtros?: string }) {
  const { descargar, ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const puedeExportar = usePuede('pagos.exportar');
  const puedeVer = usePuede('pagos.ver');
  const [ocupado, setOcupado] = useState(false);
  const [cajaOcupada, setCajaOcupada] = useState(false);
  const [copiandoCaja, setCopiandoCaja] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  if (!puedeExportar && !puedeVer) return null;

  async function exportar() {
    setOcupado(true);
    setError(null);
    setAviso(null);
    const r = await descargar(`academico/pagos/exportar${filtros}`);
    setOcupado(false);
    if (!r.ok) return setError(r.error.message);
    if (r.aviso) setAviso(r.aviso);
    else mostrar('exito', 'Exportación de pagos generada.');
  }

  async function cajaPdf() {
    setCajaOcupada(true);
    const r = await descargar('academico/pagos/caja-diaria/pdf');
    setCajaOcupada(false);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? 'Reporte de Caja Diaria descargado.' : r.error.message);
  }

  async function copiarResumenCaja() {
    if (copiandoCaja) return;
    setCopiandoCaja(true);
    const r = await ejecutar<{ data: { fecha: string; cantidad: number; total: string; por_metodo: { metodo: string; cantidad: number; total: string }[] } }>(
      'academico/pagos/caja-diaria/resumen',
      'GET',
    );
    setCopiandoCaja(false);
    if (!r.ok) return mostrar('error', r.error.message);
    const d = r.datos.data;
    const metodos = d.por_metodo.map((m) => `• ${m.metodo}: S/ ${m.total} (${m.cantidad})`).join('\n');
    const texto = `📊 *Cierre de Caja Horus (${d.fecha})*\nOperaciones confirmadas: ${d.cantidad}\n${metodos ? `${metodos}\n` : ''}*Total recaudado: S/ ${d.total}*`;
    const ok = await copiarAlPortapapeles(texto);
    mostrar(ok ? 'exito' : 'error', ok ? 'Resumen de caja copiado para WhatsApp.' : 'No se pudo copiar.');
  }

  return (
    <div className="space-y-2">
      {error ? <Alerta tipo="error">{error}</Alerta> : null}
      {aviso ? <Alerta tipo="aviso">{aviso}</Alerta> : null}
      <div className="flex flex-wrap gap-2">
        {puedeVer ? (
          <>
            <Boton variante="secundario" icono={<FileText aria-hidden="true" />} cargando={cajaOcupada} onClick={() => void cajaPdf()}>
              Caja Hoy (PDF)
            </Boton>
            <Boton variante="fantasma" icono={<Copy aria-hidden="true" />} cargando={copiandoCaja} onClick={() => void copiarResumenCaja()}>
              Copiar resumen caja
            </Boton>
            <BotonCerrarCaja />
          </>
        ) : null}
        {puedeExportar ? (
          <Boton variante="secundario" cargando={ocupado} onClick={() => void exportar()}>
            Exportar pagos (Excel)
          </Boton>
        ) : null}
      </div>
    </div>
  );
}

/** Descarga el recibo / estado de cuenta en PDF de la obligación (`pagos.ver`). */
export function BotonReciboPdf({ identificador }: { identificador: string }) {
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const puede = usePuede('pagos.ver');
  const [ocupado, setOcupado] = useState(false);
  if (!puede) return null;

  async function bajar() {
    setOcupado(true);
    const r = await descargar(`academico/pagos/obligaciones/${identificador}/recibo`, 'GET');
    setOcupado(false);
    if (!r.ok) mostrar('error', r.error.message);
  }

  return (
    <Boton variante="secundario" icono={<FileText aria-hidden="true" />} cargando={ocupado} onClick={() => void bajar()}>
      Recibo PDF
    </Boton>
  );
}
