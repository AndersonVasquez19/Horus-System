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
      <div className={cn('flex h-14 shrink-0 items-center border-b border-sidebar-border', plegada ? 'justify-center gap-0.5 px-1.5' : 'justify-between gap-2 px-4')}>
        <MarcaShell subtitulo={titulo} compacta={plegada} oscuro />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={alternar}
              aria-label={textoBoton}
              aria-expanded={!plegada}
              className="size-8 shrink-0 text-sidebar-foreground hover:bg-sidebar-hover hover:text-white"
            >
              <Icono aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={plegada ? 'right' : 'bottom'}>{textoBoton}</TooltipContent>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        <NavegacionLateral titulo={titulo} modelo={modelo} insignias={insignias} plegada={plegada} />
      </div>
    </aside>
  );
}
