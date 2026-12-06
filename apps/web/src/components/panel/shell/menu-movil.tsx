'use client';

import { Menu } from 'lucide-react';
import { useState } from 'react';
import type { InsigniasNavegacion, ModeloNavegacion } from '@/lib/panel/navegacion';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { MarcaShell } from './marca-shell';
import { NavegacionLateral } from './navegacion-lateral';

/** Menú del panel en móvil (bajo `md`): un panel lateral que se cierra al elegir una entrada, con Escape o al pulsar fuera. */
export function MenuMovil({ titulo, modelo, insignias }: { titulo: string; modelo: ModeloNavegacion; insignias?: InsigniasNavegacion }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label={`Menú de ${titulo}`}>
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0 text-sidebar-foreground">
        <SheetHeader className="h-14 justify-center border-b border-sidebar-border px-5 py-0">
          <SheetTitle className="sr-only">{`Menú de ${titulo}`}</SheetTitle>
          <SheetDescription className="sr-only">Secciones del panel a las que tienes acceso.</SheetDescription>
          <MarcaShell subtitulo={titulo} oscuro />
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto py-2">
          <NavegacionLateral titulo={titulo} modelo={modelo} insignias={insignias} alNavegar={() => setAbierto(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
