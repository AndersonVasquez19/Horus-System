import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { BotonGenerarCobro } from '@/features/academico/matriculas/acciones';
import { esPositivo, moneda } from '@/lib/panel/formato';

export interface DatosCobro {
  id: number;
  estado: string;
  eliminado?: boolean;
  obligacion_identificador?: string | null;
  estado_cobro?: string | null;
  saldo_cobro?: string | null;
  monto_pagado?: string | null;
}

/**
 * Cómo va el pago de una matrícula, igual en el listado, la ficha del estudiante y la del curso:
 * pagado (con el monto) · debe tanto (con lo abonado) · el estado del cobro. Sin cobro y vigente, ofrece generarlo.
 */
export function CeldaCobro({ m }: { m: DatosCobro }) {
  if (!m.obligacion_identificador) {
    return !m.eliminado && m.estado !== 'anulada' ? <BotonGenerarCobro matriculaId={m.id} /> : <EtiquetaEstado dominio="cobro" valor="sin_obligacion" />;
  }
  if (m.estado_cobro === 'pagada') {
    return (
      <div className="flex flex-col items-start gap-0.5">
        <EtiquetaTono tono="exito" texto="Pagado" />
        {m.monto_pagado ? <span className="text-xs text-muted-foreground tabular">{moneda(m.monto_pagado)}</span> : null}
      </div>
    );
  }
  if (esPositivo(m.saldo_cobro)) {
    return (
      <div className="flex flex-col items-start gap-0.5">
        <EtiquetaTono tono={m.estado_cobro === 'parcial' ? 'info' : 'aviso'} texto={`Debe ${moneda(m.saldo_cobro)}`} />
        <span className="text-xs text-muted-foreground tabular">{esPositivo(m.monto_pagado) ? `Abonó ${moneda(m.monto_pagado)}` : 'Sin pagos'}</span>
      </div>
    );
  }
  return <EtiquetaEstado dominio="cobro" valor={m.estado_cobro ?? 'sin_obligacion'} />;
}
