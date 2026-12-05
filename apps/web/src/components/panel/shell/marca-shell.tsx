import { LogoHorus } from '@/components/panel/logo-horus';
import { rutas } from '@/lib/panel/rutas';
import Link from 'next/link';

/** Marca del panel sobre fondo claro. `compacta`: solo el logo (barra plegada), con el nombre como texto accesible. */
export function MarcaShell({ subtitulo, compacta = false }: { subtitulo: string; compacta?: boolean }) {
  return (
    <Link href={rutas.inicio} className="flex min-w-0 items-center gap-2.5 rounded-control">
      <LogoHorus className="h-7 w-auto shrink-0" prioridad />
      <span className={compacta ? 'sr-only' : 'min-w-0 leading-tight'}>
        <span className="block text-sm font-semibold tracking-tight text-foreground">Horus Group</span>
        <span className="block truncate text-xs text-sidebar-foreground">{subtitulo}</span>
      </span>
    </Link>
  );
}
