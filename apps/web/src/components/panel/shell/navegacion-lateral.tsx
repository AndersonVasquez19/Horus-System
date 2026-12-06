'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { estaActiva, type InsigniasNavegacion, type ModeloNavegacion } from '@/lib/panel/navegacion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { plural } from '@/lib/panel/formato';
import { cn } from '@/lib/utils';
import { ICONOS_NAVEGACION } from './iconos';

interface NavegacionLateralProps {
  titulo: string;
  modelo: ModeloNavegacion;
  insignias?: InsigniasNavegacion;
  /** Solo íconos (barra plegada en escritorio): el nombre pasa a un tooltip y al texto accesible. */
  plegada?: boolean;
  /** Se llama al elegir una entrada (el menú móvil se cierra). */
  alNavegar?: () => void;
}

const TOPE_INSIGNIA = 99;

/**
 * Menú del panel por grupos, con la entrada activa marcada (`aria-current`) y contadores de pendientes. La usan la
 * barra lateral de escritorio y el menú móvil; el modelo ya llega filtrado por permisos desde el servidor.
 */
export function NavegacionLateral({ titulo, modelo, insignias = {}, plegada = false, alNavegar }: NavegacionLateralProps) {
  const ruta = usePathname();

  if (modelo.length === 0) {
    return (
      <nav aria-label={`Navegación de ${titulo}`} className="px-3 py-2">
        <p className="px-2 text-sm text-muted-foreground">Sin módulos disponibles todavía.</p>
      </nav>
    );
  }

  return (
    <nav aria-label={`Navegación de ${titulo}`} className="flex flex-col gap-5 px-3 py-2 print:hidden">
      {modelo.map((grupo) => {
        const idGrupo = `nav-grupo-${grupo.id}`;
        return (
          <div key={grupo.id}>
            {grupo.etiqueta ? (
              <p id={idGrupo} className={cn('mb-1 px-2 text-micro font-semibold tracking-[0.06em] text-sidebar-label uppercase', plegada && 'sr-only')}>
                {grupo.etiqueta}
              </p>
            ) : null}
            <ul aria-labelledby={grupo.etiqueta ? idGrupo : undefined} className="flex flex-col gap-0.5">
              {grupo.elementos.map((elemento) => {
                const insignia = insignias[elemento.id] ?? 0;
                if (elemento.soloConPendientes && insignia === 0) return null;
                const activa = estaActiva(elemento, ruta);
                const exacta = ruta === elemento.href;
                const Icono = ICONOS_NAVEGACION[elemento.icono];
                const textoInsignia = insignia > TOPE_INSIGNIA ? `${TOPE_INSIGNIA}+` : String(insignia);
                const enlace = (
                  <Link
                    href={elemento.href}
                    aria-current={activa ? (exacta ? 'page' : 'true') : undefined}
                    onClick={alNavegar}
                    className={cn(
                      'relative flex h-9 items-center gap-2.5 rounded-control px-2 text-sm transition-colors duration-150',
                      activa
                        ? 'bg-transparent font-semibold text-white hover:bg-sidebar-hover'
                        : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-white',
                      activa && !plegada && 'before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-brand',
                      plegada && 'justify-center px-0',
                    )}
                  >
                    <Icono className={cn('size-4 shrink-0', activa ? 'text-white' : 'text-sidebar-icon')} aria-hidden="true" />
                    <span className={cn('min-w-0 flex-1 truncate', plegada && 'sr-only')}>{elemento.etiqueta}</span>
                    {insignia > 0 ? (
                      plegada ? (
                        <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary ring-2 ring-sidebar" aria-hidden="true" />
                      ) : (
                        <span className="rounded-full bg-primary px-1.5 text-xs leading-5 font-medium text-primary-foreground tabular" aria-hidden="true">
                          {textoInsignia}
                        </span>
                      )
                    ) : null}
                    {insignia > 0 ? <span className="sr-only">{`, ${plural(insignia, 'pendiente')}`}</span> : null}
                  </Link>
                );
                return (
                  <li key={elemento.id}>
                    {plegada ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{enlace}</TooltipTrigger>
                        <TooltipContent side="right">{elemento.etiqueta}</TooltipContent>
                      </Tooltip>
                    ) : (
                      enlace
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
