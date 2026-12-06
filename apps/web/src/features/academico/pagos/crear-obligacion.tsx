'use client';

import { CirclePlus, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { normalizarImporte } from '@/lib/panel/captura';
import { aCentimos } from '@/lib/panel/formato';
import { FECHA_MAXIMA, FECHA_MINIMA } from '@/lib/panel/reglas';
import { esquemaObligacion, problemaCuotas, type CuotaBorrador } from './esquemas';

const MAXIMO_CUOTAS = 24;
const cuotaVacia = (): CuotaBorrador => ({ monto: '', vence: '' });

/** Crea la obligación de pago de una matrícula (completo o fraccionado). La suma de cuotas se valida aquí y en Laravel. */
export function BotonCrearObligacion({ matriculaId, lado = 'derecha', ancho = 'lg' }: { matriculaId: number; lado?: 'centro' | 'derecha'; ancho?: 'sm' | 'lg' | 'xl' }) {
  const puede = usePuede('pagos.planificar');
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  if (!puede) return null;
  return (
    <>
      <Boton variante="secundario" icono={<Plus aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Cobro en cuotas
      </Boton>
      <Dialogo abierto={abierto} lado={lado} ancho={ancho} titulo="Cobro en cuotas" descripcion="Solo soles (PEN), monto fijo." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        {abierto ? <FormularioObligacion matriculaId={matriculaId} onOcupado={setOcupado} onCerrar={() => setAbierto(false)} /> : null}
      </Dialogo>
    </>
  );
}

function FormularioObligacion({ matriculaId, onOcupado, onCerrar }: { matriculaId: number; onOcupado: (b: boolean) => void; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [cuotas, setCuotas] = useState<CuotaBorrador[]>([cuotaVacia(), cuotaVacia()]);
  const [errorCuotas, setErrorCuotas] = useState<string | null>(null);
  const f = useFormularioPanel({
    esquema: esquemaObligacion,
    valores: { concepto: '', plan: 'completo' as 'completo' | 'fraccionado', monto_total: '' },
    onOcupado,
    enviar: async (d) => {
      setErrorCuotas(null);
      const normalizadas = cuotas.map((c) => ({ monto: normalizarImporte(c.monto), vence: c.vence }));
      if (d.plan === 'fraccionado') {
        const problema = problemaCuotas(normalizadas, aCentimos(d.monto_total), aCentimos);
        if (problema) {
          setErrorCuotas(problema);
          return { ok: false as const, estado: 422, error: { message: 'Revisa las cuotas.', code: 'cuotas' } };
        }
      }
      return ejecutar<{ message: string }>(`academico/matriculas/${matriculaId}/obligacion`, 'POST', {
        ...d,
        cuotas: d.plan === 'fraccionado' ? normalizadas : undefined,
      });
    },
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r.message);
      router.refresh();
    },
  });
  const fraccionado = f.form.watch('plan') === 'fraccionado';
  const actualizar = (i: number, campo: keyof CuotaBorrador, valor: string) => setCuotas((p) => p.map((c, k) => (k === i ? { ...c, [campo]: valor } : c)));
  const errorDeCuotas = errorCuotas ?? f.errorLista('cuotas' as never);

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <Campo etiqueta="Concepto" required maxLength={120} {...f.registro('concepto')} error={f.error('concepto')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSeleccion etiqueta="Plan" {...f.registro('plan')} error={f.error('plan')} opciones={{ completo: 'Pago completo', fraccionado: 'Fraccionado en cuotas' }} />
        <Campo
          etiqueta="Monto total (S/)"
          type="text"
          inputMode="decimal"
          filtro="decimal"
          maxLength={12}
          required
          ayuda="Puedes escribir coma o punto: 250,00"
          {...f.registro('monto_total', { setValueAs: normalizarImporte })}
          error={f.error('monto_total')}
        />
      </div>
      {fraccionado ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground">Cuotas</legend>
          {cuotas.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <Campo
                etiqueta={`Cuota ${i + 1} (S/)`}
                type="text"
                inputMode="decimal"
                filtro="decimal"
                maxLength={12}
                required
                value={c.monto}
                onChange={(e) => actualizar(i, 'monto', e.target.value)}
              />
              <Campo etiqueta="Vence" type="date" min={FECHA_MINIMA} max={FECHA_MAXIMA} required value={c.vence} onChange={(e) => actualizar(i, 'vence', e.target.value)} />
              <Boton
                variante="fantasma"
                aria-label={`Quitar cuota ${i + 1}`}
                disabled={cuotas.length <= 2}
                onClick={() => setCuotas((p) => p.filter((_, k) => k !== i))}
                icono={<Trash2 aria-hidden="true" />}
              />
            </div>
          ))}
          {errorDeCuotas ? <p className="text-sm text-danger-fg">{errorDeCuotas}</p> : null}
          <Boton
            variante="secundario"
            disabled={cuotas.length >= MAXIMO_CUOTAS}
            onClick={() => setCuotas((p) => [...p, cuotaVacia()])}
            icono={<CirclePlus aria-hidden="true" />}
          >
            Añadir cuota
          </Boton>
        </fieldset>
      ) : null}
      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCerrar} disabled={f.guardando}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={f.guardando}>
          Crear
        </Boton>
      </div>
    </form>
  );
}
