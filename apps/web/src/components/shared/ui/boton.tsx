import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Variante = 'primario' | 'secundario' | 'peligro' | 'fantasma';

const VARIANTE: Record<Variante, 'default' | 'outline' | 'destructive' | 'ghost'> = {
  primario: 'default',
  secundario: 'outline',
  peligro: 'destructive',
  fantasma: 'ghost',
};

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamano?: 'default' | 'sm' | 'xs';
  cargando?: boolean;
  icono?: ReactNode;
  /** React 19 entrega `ref` como prop: llega al `<button>` por `...resto`. */
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Botón con estado de carga, sobre las variantes de `components/ui/button` (shadcn). Mientras `cargando`, queda
 * deshabilitado y anuncia `aria-busy`.
 */
export function Boton({ variante = 'primario', tamano = 'default', cargando = false, icono, className, disabled, children, type = 'button', ...resto }: BotonProps) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={cn(buttonVariants({ variant: VARIANTE[variante], size: tamano }), className)}
      {...resto}
    >
      {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : icono}
      {children}
    </button>
  );
}
