import { plural } from '@/lib/panel/formato';
import { cn } from '@/lib/utils';

/*
 * Firma del panel: el aula como rejilla de asientos. Cada punto es un cupo de la convocatoria: lleno = matrícula
 * pagada, ámbar = matrícula pendiente de pago, contorno = libre. Se lee de un vistazo cuánto falta para llenar un
 * grupo, algo que un porcentaje no transmite.
 *
 * La rejilla es decorativa para lectores de pantalla: la misma información va en `aria-label` y en la leyenda.
 */

interface RejillaCuposProps {
  cupos: number;
  pagadas: number;
  pendientes: number;
  /**
   * Sin desglose de cobro (p. ej. el resumen del tablero solo trae ocupados): `pagadas` cuenta como «ocupado» y el
   * texto accesible no habla de pagos.
   */
  sinDesglose?: boolean;
  /** Tamaño de cada asiento. */
  tamano?: 'sm' | 'md';
  className?: string;
}

export function resumenCupos({ cupos, pagadas, pendientes, sinDesglose = false }: Pick<RejillaCuposProps, 'cupos' | 'pagadas' | 'pendientes' | 'sinDesglose'>): string {
  const libres = Math.max(0, cupos - pagadas - pendientes);
  if (sinDesglose) return `${plural(pagadas + pendientes, 'cupo ocupado', 'cupos ocupados')} y ${plural(libres, 'libre')} de ${cupos}`;
  return `${plural(pagadas, 'pagada')}, ${plural(pendientes, 'pendiente')} de pago y ${plural(libres, 'cupo libre', 'cupos libres')} de ${cupos}`;
}

export function RejillaCupos({ cupos, pagadas, pendientes, sinDesglose = false, tamano = 'sm', className }: RejillaCuposProps) {
  const total = Math.max(0, cupos);
  const llenos = Math.min(pagadas, total);
  const ambar = Math.min(pendientes, total - llenos);
  const asiento = tamano === 'sm' ? 'size-2.5' : 'size-3.5';

  return (
    <div role="img" aria-label={resumenCupos({ cupos: total, pagadas, pendientes, sinDesglose })} className={cn('flex flex-wrap gap-1', className)}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn(
            'rounded-full',
            asiento,
            i < llenos ? 'bg-primary' : i < llenos + ambar ? 'bg-warning-solid' : 'border border-border-strong bg-card',
          )}
        />
      ))}
    </div>
  );
}

/** Leyenda de la rejilla, para mostrarla una sola vez por tablero. */
export function LeyendaCupos({ className, sinDesglose = false }: { className?: string; sinDesglose?: boolean }) {
  const item = 'inline-flex items-center gap-1.5';
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      <li className={item}><span className="size-2.5 rounded-full bg-primary" aria-hidden="true" />{sinDesglose ? 'Ocupado' : 'Pagada'}</li>
      {sinDesglose ? null : <li className={item}><span className="size-2.5 rounded-full bg-warning-solid" aria-hidden="true" />Pendiente de pago</li>}
      <li className={item}><span className="size-2.5 rounded-full border border-border-strong bg-card" aria-hidden="true" />Libre</li>
    </ul>
  );
}
