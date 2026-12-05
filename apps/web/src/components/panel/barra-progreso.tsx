import type { Tono } from '@/lib/panel/estados';
import { cn } from '@/lib/utils';

const RELLENO: Record<Tono | 'primario', string> = {
  primario: 'bg-primary',
  exito: 'bg-success-solid',
  aviso: 'bg-warning-solid',
  peligro: 'bg-danger-solid',
  info: 'bg-info-solid',
  progreso: 'bg-progress-solid',
  neutro: 'bg-neutral-solid',
};

const porcentaje = (valor: number, total: number) => (total > 0 ? Math.min(100, Math.max(0, (valor / total) * 100)) : 0);

/**
 * Barra simple (ocupación de cupos, avance). Es `role="meter"`: la cifra viaja a los lectores de pantalla. El texto
 * visible lo pone quien la usa, junto a la barra.
 */
export function BarraProgreso({ valor, total, etiqueta, tono = 'primario', className }: {
  valor: number;
  total: number;
  /** Nombre accesible: «Cupos ocupados». */
  etiqueta: string;
  tono?: Tono | 'primario';
  className?: string;
}) {
  const pct = porcentaje(valor, total);
  return (
    <div
      role="meter"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(valor, total)}
      aria-valuetext={`${valor} de ${total}`}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-200', RELLENO[tono])} style={{ width: `${pct}%` }} />
    </div>
  );
}

export interface SegmentoProgreso {
  etiqueta: string;
  valor: number;
  /** Texto ya formateado para la leyenda («S/ 350.00»). */
  texto: string;
  tono: Tono | 'primario';
}

/**
 * Barra apilada con leyenda (cobrado, pendiente, vencido). La leyenda repite cada cifra en texto: nada depende solo
 * del color.
 */
export function BarraSegmentada({ titulo, segmentos, total }: { titulo: string; segmentos: readonly SegmentoProgreso[]; total: number }) {
  const descripcion = `${titulo}: ${segmentos.map((s) => `${s.etiqueta} ${Math.round(porcentaje(s.valor, total))} %`).join(', ')}`;
  return (
    <div>
      <div role="img" aria-label={descripcion} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
        {segmentos.map((s) =>
          s.valor > 0 ? <div key={s.etiqueta} className={cn('h-full first:rounded-l-full last:rounded-r-full', RELLENO[s.tono])} style={{ width: `${porcentaje(s.valor, total)}%` }} /> : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {segmentos.map((s) => (
          <li key={s.etiqueta} className="flex items-center gap-2 text-muted-foreground">
            <span className={cn('size-2 rounded-full', RELLENO[s.tono])} aria-hidden="true" />
            {s.etiqueta}
            <span className="font-medium text-foreground tabular">{s.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
