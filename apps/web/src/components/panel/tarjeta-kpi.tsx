import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface Variacion {
  /** Diferencia ya calculada respecto del periodo anterior (p. ej. `12.5` = +12,5 %). */
  valor: number;
  /** Texto que la acompaña: «vs. mes anterior». */
  referencia: string;
  /** Si subir es malo (p. ej. deuda vencida), el color se invierte. */
  subirEsMalo?: boolean;
}

interface TarjetaKpiProps {
  etiqueta: string;
  /** Cifra ya formateada. */
  valor: string;
  /** Línea secundaria bajo la cifra. */
  detalle?: ReactNode;
  variacion?: Variacion;
  /** Serie real de los últimos periodos (la más antigua primero) para la curva. Sin datos reales, no se dibuja. */
  serie?: readonly number[];
  /** Descripción accesible de la serie: «Matrículas por mes, de julio a diciembre: 12, 18, …». */
  descripcionSerie?: string;
  /** La tarjeta entera lleva al listado que explica la cifra. */
  href?: string;
}

const formatoVariacion = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });

function Curva({ serie, descripcion }: { serie: readonly number[]; descripcion?: string }) {
  const ancho = 120;
  const alto = 36;
  const max = Math.max(...serie);
  const min = Math.min(...serie);
  const rango = max - min || 1;
  const paso = ancho / (serie.length - 1);
  const puntos = serie.map((v, i) => [i * paso, alto - 3 - ((v - min) / rango) * (alto - 6)] as const);
  const linea = puntos.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${linea} L${ancho},${alto} L0,${alto} Z`;
  const ultimo = puntos[puntos.length - 1];

  return (
    <svg
      viewBox={`0 0 ${ancho} ${alto}`}
      className="h-9 w-28 shrink-0 overflow-visible text-primary"
      role={descripcion ? 'img' : undefined}
      aria-label={descripcion}
      aria-hidden={descripcion ? undefined : true}
    >
      <path d={area} className="fill-primary-soft" />
      <path d={linea} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      {ultimo ? <circle cx={ultimo[0]} cy={ultimo[1]} r={2.5} className="fill-card" stroke="currentColor" strokeWidth={1.75} /> : null}
    </svg>
  );
}

function IndicadorVariacion({ valor, referencia, subirEsMalo = false }: Variacion) {
  const sube = valor > 0;
  const baja = valor < 0;
  const bueno = subirEsMalo ? baja : sube;
  const malo = subirEsMalo ? sube : baja;
  const Icono = sube ? ArrowUpRight : baja ? ArrowDownRight : Minus;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full px-1.5 text-xs leading-5 font-medium tabular',
          bueno && 'bg-success-bg text-success-fg',
          malo && 'bg-danger-bg text-danger-fg',
          !bueno && !malo && 'bg-neutral-bg text-neutral-fg',
        )}
      >
        <Icono className="size-3.5" aria-hidden="true" />
        {formatoVariacion.format(valor)} %
      </span>
      {referencia}
    </p>
  );
}

/** Indicador del tablero: etiqueta, cifra, variación y, si hay historia real, su curva. */
export function TarjetaKpi({ etiqueta, valor, detalle, variacion, serie, descripcionSerie, href }: TarjetaKpiProps) {
  const conCurva = serie !== undefined && serie.length >= 2;
  const contenido = (
    <Card className={cn('@container h-full justify-between p-4 sm:p-5', href && 'transition-colors duration-150 group-hover:border-border-strong')}>
      <div>
        <p className="text-sm font-medium text-muted-foreground">{etiqueta}</p>
        <div className="mt-2 flex items-end justify-between gap-4">
          <p className="min-w-0 text-2xl font-semibold wrap-break-word text-foreground tabular @[12rem]:text-cifra">{valor}</p>
          {conCurva ? <Curva serie={serie} descripcion={descripcionSerie} /> : null}
        </div>
      </div>
      <div>
        {variacion ? <IndicadorVariacion {...variacion} /> : null}
        {detalle ? <div className="mt-2 text-sm text-muted-foreground">{detalle}</div> : null}
      </div>
    </Card>
  );

  return href ? (
    <Link href={href} className="group block h-full rounded-card">
      {contenido}
    </Link>
  ) : (
    contenido
  );
}
