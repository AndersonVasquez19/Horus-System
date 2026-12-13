'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export interface ElementoPestana {
  id: string;
  etiqueta: string;
  insignia?: number | string;
  contenido: ReactNode;
}

interface PestanasProps {
  elementos: ElementoPestana[];
  inicial?: string;
  etiquetaAria?: string;
  /**
   * Dentro de un `Dialogo`: este contenido y las pestañas (subrayadas, en una sola fila) quedan fijos arriba y solo se
   * desplaza el panel. Sin ella, las pestañas se ven como siempre.
   */
  cabeceraFija?: ReactNode;
}

/**
 * Pestañas accesibles basadas en Radix UI Tabs (`components/ui/tabs`), para dividir fichas de detalle
 * sin obligar a recorrer una sábana vertical de módulos.
 */
export function Pestanas({ elementos, inicial, etiquetaAria = 'Secciones', cabeceraFija }: PestanasProps) {
  const validos = elementos.filter(Boolean);
  const [activa, setActiva] = useState<string>(inicial ?? validos[0]?.id ?? '');
  const actual = validos.find((e) => e.id === activa) ?? validos[0];
  const listaRef = useRef<HTMLDivElement | null>(null);

  if (!actual) return null;

  const fija = cabeceraFija !== undefined;

  function alCambiar(nuevoId: string) {
    setActiva(nuevoId);
    if (!fija) return;
    const lista = listaRef.current;
    if (!lista) return;
    const cuerpo = lista.closest('[data-cuerpo-dialogo]');
    if (cuerpo) cuerpo.scrollTop = 0;
    requestAnimationFrame(() => {
      lista.querySelector<HTMLElement>('[data-state="active"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  const lista = (
    <TabsList
      ref={listaRef}
      variant="line"
      aria-label={etiquetaAria}
      className={cn(
        'h-10 w-full justify-start gap-1 overflow-x-auto rounded-none p-0 print:hidden',
        fija ? '-mb-px' : 'border-b border-border',
      )}
    >
      {validos.map((el) => (
        <TabsTrigger
          key={el.id}
          value={el.id}
          className="group/tab h-10 flex-none cursor-pointer rounded-none border-0 px-3 text-muted-foreground hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground after:bottom-0 after:h-0.5"
        >
          <span>{el.etiqueta}</span>
          {el.insignia !== undefined ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs leading-5 text-muted-foreground tabular group-data-[state=active]/tab:bg-primary-soft group-data-[state=active]/tab:text-primary">
              {el.insignia}
            </span>
          ) : null}
        </TabsTrigger>
      ))}
    </TabsList>
  );

  return (
    <Tabs value={actual.id} onValueChange={alCambiar} className="gap-5">
      {fija ? (
        // `-top-4` y los márgenes negativos anulan el relleno del cuerpo del diálogo (px-5 py-4).
        <div className="sticky -top-4 z-20 -mx-5 -mt-4 border-b border-border bg-card px-5 pt-4">
          {cabeceraFija}
          {lista}
        </div>
      ) : (
        lista
      )}

      {validos.map((el) => (
        <TabsContent key={el.id} value={el.id}>
          {el.contenido}
        </TabsContent>
      ))}
    </Tabs>
  );
}
