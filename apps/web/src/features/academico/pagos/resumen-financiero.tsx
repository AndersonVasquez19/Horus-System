import { BarraProgreso } from '@/components/panel/barra-progreso';
import type { ObligacionDetalle } from '@/features/academico/tipos';
import { aCentimos, esPositivo, moneda } from '@/lib/panel/formato';
import { cn } from '@/lib/utils';

/**
 * Total, pagado y saldo de la obligación, con el avance del cobro. La lista de pagos y comprobantes vive debajo, en
 * `AccionesObligacion`, sin repetirse aquí.
 */
export function ResumenFinanciero({ obligacion: o }: { obligacion: ObligacionDetalle }) {
  const total = aCentimos(o.monto_total) || 0;
  const pagado = aCentimos(o.pagado) || 0;
  const porcentaje = total > 0 ? Math.min(100, Math.round((pagado / total) * 100)) : 0;

  const cifras = [
    { etiqueta: 'Total', valor: o.monto_total, clase: 'text-foreground' },
    { etiqueta: 'Pagado', valor: o.pagado, clase: esPositivo(o.pagado) ? 'text-success-fg' : 'text-foreground' },
    { etiqueta: 'Saldo pendiente', valor: o.saldo, clase: esPositivo(o.saldo) ? 'text-warning-fg' : 'text-muted-foreground' },
  ];

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-1 divide-y divide-border rounded-control border border-border bg-muted/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {cifras.map((c) => (
          <div key={c.etiqueta} className="px-3.5 py-2.5">
            <dt className="text-xs font-medium text-muted-foreground">{c.etiqueta}</dt>
            <dd className={cn('mt-0.5 text-base font-semibold tabular', c.clase)}>{moneda(c.valor)}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-medium text-muted-foreground">{o.concepto}</span>
          <span className="shrink-0 font-semibold text-foreground tabular">{porcentaje} % cobrado</span>
        </div>
        <BarraProgreso valor={porcentaje} total={100} etiqueta="Porcentaje cobrado" tono={porcentaje >= 100 ? 'exito' : 'primario'} className="h-2" />
        {esPositivo(o.pendiente_confirmar) ? (
          <p className="text-xs font-medium text-warning-fg tabular">Hay {moneda(o.pendiente_confirmar)} en abonos pendientes de confirmación.</p>
        ) : null}
      </div>
    </div>
  );
}
