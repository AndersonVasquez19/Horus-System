import { LogoHorus } from '@/components/panel/logo-horus';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';
import Link from 'next/link';

/** Marca del panel. `compacta`: solo el logo (barra plegada), con el nombre como texto accesible. */
export function MarcaShell({ subtitulo, compacta = false, oscuro = false }: { subtitulo: string; compacta?: boolean; oscuro?: boolean }) {
  return (
    <Link href={rutas.inicio} className="flex min-w-0 items-center gap-2.5 rounded-control">
      <LogoHorus className="h-7 w-auto shrink-0" prioridad />
      <span className={compacta ? 'sr-only' : 'min-w-0 leading-tight'}>
        <span className={cn('block text-sm font-semibold tracking-tight', oscuro ? 'text-white' : 'text-foreground')}>Horus Group</span>
        <span className={cn('block truncate text-xs', oscuro ? 'text-sidebar-foreground' : 'text-muted-foreground')}>{subtitulo}</span>
      </span>
    </Link>
  );
}
