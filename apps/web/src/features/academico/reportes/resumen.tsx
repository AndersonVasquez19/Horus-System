import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import { Card, CardContent } from '@/components/ui/card';
import { moneda } from '@/lib/panel/formato';
import { cifra, type Reporte } from './definicion';
import { resumenDe } from './vista-previa';

/** Cifras del reporte (las mismas de la vista previa) y, en pagos, el avance de cobro. */
export function ResumenReporte({ reporte, hayFiltros }: { reporte: Reporte; hayFiltros: boolean }) {
  const detalle = hayFiltros ? 'Con los filtros aplicados' : undefined;
  return (
    <div className="space-y-4">
      <section aria-label="Resumen del reporte" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] sm:gap-4">
        {resumenDe(reporte).map((dato) => (
          <TarjetaKpi key={dato.etiqueta} etiqueta={dato.etiqueta} valor={dato.valor} detalle={detalle} />
        ))}
      </section>
      {reporte.familia === 'cobranza' ? <AvanceCobro facturado={cifra(reporte.resumen.total_facturado)} cobrado={cifra(reporte.resumen.cobrado)} saldo={cifra(reporte.resumen.saldo_pendiente)} /> : null}
    </div>
  );
}

const porcentaje = (valor: number, total: number) => (total > 0 ? Math.min(100, Math.max(0, (valor / total) * 100)) : 0);
const entero = (n: number) => `${Math.round(n)} %`;

/**
 * Barra apilada de lo cobrado frente al saldo. La barra es una imagen con descripción; las cifras están además como
 * texto en la leyenda, así que nada depende solo del color.
 */
function AvanceCobro({ facturado, cobrado, saldo }: { facturado: number; cobrado: number; saldo: number }) {
  if (facturado <= 0) return null;
  const segmentos = [
    { etiqueta: 'Cobrado', valor: cobrado, clase: 'bg-success-solid' },
    { etiqueta: 'Saldo pendiente', valor: saldo, clase: 'bg-warning-solid' },
  ];
  const descripcion = `Avance de cobro: ${segmentos.map((s) => `${s.etiqueta} ${entero(porcentaje(s.valor, facturado))}`).join(', ')}`;

  return (
    <Card>
      <CardContent className="pt-5">
        <figure>
          <figcaption className="text-sm font-medium text-muted-foreground">Avance de cobro</figcaption>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground tabular">{entero(porcentaje(cobrado, facturado))} cobrado</p>
          <div role="img" aria-label={descripcion} className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted">
            {segmentos.map((s) => (s.valor > 0 ? <div key={s.etiqueta} className={s.clase} style={{ width: `${porcentaje(s.valor, facturado)}%` }} /> : null))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-foreground">
            {segmentos.map((s) => (
              <li key={s.etiqueta} className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${s.clase}`} aria-hidden="true" />
                <span>
                  {s.etiqueta}: <strong className="font-semibold tabular">{moneda(String(s.valor))}</strong>
                </span>
              </li>
            ))}
          </ul>
        </figure>
      </CardContent>
    </Card>
  );
}
