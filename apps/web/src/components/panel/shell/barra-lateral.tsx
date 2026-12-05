'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useState } from 'react';
import type { InsigniasNavegacion, ModeloNavegacion } from '@/lib/panel/navegacion';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { MarcaShell } from './marca-shell';
import { NavegacionLateral } from './navegacion-lateral';

/** Cookie con la preferencia de barra plegada: la lee el servidor para pintar el ancho correcto desde el primer byte. */
export const COOKIE_BARRA_PLEGADA = 'horus_panel_barra';
const UN_ANIO = 60 * 60 * 24 * 365;

interface BarraLateralProps {
  titulo: string;
  modelo: ModeloNavegacion;
  insignias?: InsigniasNavegacion;
  plegadaInicial: boolean;
}

/** Barra lateral de escritorio (desde `md`): marca, menú por grupos y botón para plegarla a solo íconos. */
export function BarraLateral({ titulo, modelo, insignias, plegadaInicial }: BarraLateralProps) {
  const [plegada, setPlegada] = useState(plegadaInicial);

  function alternar() {
    const siguiente = !plegada;
    setPlegada(siguiente);
    document.cookie = `${COOKIE_BARRA_PLEGADA}=${siguiente ? '1' : '0'}; path=/admin; max-age=${UN_ANIO}; samesite=lax`;
  }

  const textoBoton = plegada ? 'Expandir barra lateral' : 'Plegar barra lateral';
  const Icono = plegada ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      aria-label="Barra lateral"
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out md:flex print:hidden',
        plegada ? 'w-16' : 'w-64',
      )}
    >
      <div className={cn('flex h-14 shrink-0 items-center', plegada ? 'justify-center px-2' : 'px-5')}>
        <MarcaShell subtitulo={titulo} compacta={plegada} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        <NavegacionLateral titulo={titulo} modelo={modelo} insignias={insignias} plegada={plegada} />
      </div>
      <div className={cn('shrink-0 border-t border-sidebar-border p-3', plegada && 'flex justify-center px-2')}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={plegada ? 'icon' : 'sm'}
              onClick={alternar}
              aria-label={plegada ? textoBoton : undefined}
              aria-expanded={!plegada}
              className={cn('text-sidebar-foreground hover:bg-sidebar-hover hover:text-foreground', !plegada && 'w-full justify-start')}
            >
              <Icono aria-hidden="true" />
              {plegada ? null : textoBoton}
            </Button>
          </TooltipTrigger>
          {plegada ? <TooltipContent side="right">{textoBoton}</TooltipContent> : null}
        </Tooltip>
      </div>
    </aside>
  );
}
