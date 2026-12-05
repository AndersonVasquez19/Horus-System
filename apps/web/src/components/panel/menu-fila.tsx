'use client';

import Link from 'next/link';
import { ArrowUpRight, ChevronDown, Copy, ExternalLink, Loader2, Mail, MoreHorizontal, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAvisos } from '@/components/shared/ui/avisos';

interface ConIcono {
  /**
   * Icono de lucide; si falta, `copiar` y `enlace` usan uno por defecto. Es una función: solo se asigna en menús
   * armados dentro de componentes cliente (lo que llega de una página de servidor debe ser serializable).
   */
  icono?: LucideIcon;
}

export type ElementoMenuFila =
  | ({ tipo: 'enlace'; etiqueta: string; href: string; externo?: boolean } & ConIcono)
  | ({ tipo: 'copiar'; etiqueta: string; valor: string; aviso?: string } & ConIcono)
  | ({ tipo: 'accion'; etiqueta: string; onClick: () => void; peligro?: boolean } & ConIcono);

interface MenuFilaProps {
  /** Nombre accesible del botón ⋯ y del menú: «Más acciones para matrícula #12». */
  etiqueta?: string;
  elementos: readonly ElementoMenuFila[];
  /** Botón con texto en lugar de ⋯ (p. ej. «Exportar»): su texto visible es el nombre accesible (WCAG 2.5.3). */
  disparador?: { texto: string; icono?: LucideIcon };
  /** Operación en curso: indicador en el disparador, que queda deshabilitado. */
  cargando?: boolean;
}

/** Bloques del menú: 0 navegar y editar · 1 contactar · 2 copiar · 3 destructivas (siempre al final y apartadas). */
function bloqueDe(elemento: ElementoMenuFila): 0 | 1 | 2 | 3 {
  if (elemento.tipo === 'accion') return elemento.peligro ? 3 : 0;
  if (elemento.tipo === 'copiar') return 2;
  return elemento.externo ? 1 : 0;
}

const TITULOS: Partial<Record<number, string>> = { 1: 'Contactar', 2: 'Copiar' };
/** Con tantos elementos o más, los bloques de contacto y copiado llevan título. */
const MINIMO_PARA_TITULOS = 6;

function agrupar(elementos: readonly ElementoMenuFila[]): { bloque: number; elementos: ElementoMenuFila[] }[] {
  const grupos = new Map<number, ElementoMenuFila[]>();
  for (const elemento of elementos) {
    const bloque = bloqueDe(elemento);
    grupos.set(bloque, [...(grupos.get(bloque) ?? []), elemento]);
  }
  return [...grupos.entries()].sort(([a], [b]) => a - b).map(([bloque, lista]) => ({ bloque, elementos: lista }));
}

function iconoDe(elemento: ElementoMenuFila): LucideIcon | undefined {
  if (elemento.icono) return elemento.icono;
  if (elemento.tipo === 'copiar') return Copy;
  if (elemento.tipo === 'enlace') return !elemento.externo ? ArrowUpRight : elemento.href.startsWith('mailto:') ? Mail : ExternalLink;
  return undefined;
}

/**
 * Menú de acciones de una fila o de una cabecera (Radix: foco, teclado, posición y escape resueltos). Ordena los
 * elementos por bloques para que todos los listados compartan la misma estructura.
 */
export function MenuFila({ etiqueta = 'Más acciones', elementos, disparador, cargando = false }: MenuFilaProps) {
  const { mostrar } = useAvisos();
  const grupos = useMemo(() => agrupar(elementos), [elementos]);
  const conTitulos = elementos.length >= MINIMO_PARA_TITULOS;
  const [abierto, setAbierto] = useState(false);
  const contenido = useRef<HTMLDivElement>(null);

  // Abierto con el ratón, Radix deja el foco en el panel; el patrón de botón de menú lo pone en el primer ítem.
  useEffect(() => {
    if (!abierto) return undefined;
    const id = requestAnimationFrame(() => {
      const panel = contenido.current;
      if (panel && document.activeElement === panel) panel.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [abierto]);

  if (elementos.length === 0) return null;

  function copiar(valor: string, aviso?: string) {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      mostrar('error', 'El portapapeles no está disponible.');
      return;
    }
    navigator.clipboard.writeText(valor).then(
      () => mostrar('exito', aviso ?? 'Copiado al portapapeles.'),
      () => mostrar('error', 'No se pudo copiar al portapapeles.'),
    );
  }

  const IconoDisparador = disparador?.icono;

  return (
    <DropdownMenu modal={false} open={abierto} onOpenChange={setAbierto}>
      <DropdownMenuTrigger asChild disabled={cargando}>
        {disparador ? (
          // Nombre accesible completo («Contactar a Ana») solo si empieza por el texto visible (WCAG 2.5.3).
          <Button variant="outline" aria-label={etiqueta.startsWith(disparador.texto) && etiqueta !== disparador.texto ? etiqueta : undefined}>
            {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : IconoDisparador ? <IconoDisparador aria-hidden="true" /> : null}
            {disparador.texto}
            <ChevronDown className="text-muted-foreground" aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label={etiqueta}>
            {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <MoreHorizontal aria-hidden="true" />}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60 max-w-[calc(100vw-1rem)]"
        ref={contenido}
      >
        {grupos.map(({ bloque, elementos: lista }, indiceGrupo) => {
          const titulo = conTitulos ? TITULOS[bloque] : undefined;
          return (
            <Fragment key={bloque}>
              {indiceGrupo > 0 ? <DropdownMenuSeparator /> : null}
              {titulo ? <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{titulo}</DropdownMenuLabel> : null}
              {lista.map((elemento) => {
                const Icono = iconoDe(elemento);
                const icono = Icono ? <Icono aria-hidden="true" /> : null;
                if (elemento.tipo === 'enlace') {
                  return (
                    <DropdownMenuItem key={`${elemento.etiqueta}-${elemento.href}`} asChild>
                      {elemento.externo ? (
                        <a href={elemento.href} target={elemento.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer">
                          {icono}
                          {elemento.etiqueta}
                        </a>
                      ) : (
                        <Link href={elemento.href}>
                          {icono}
                          {elemento.etiqueta}
                        </Link>
                      )}
                    </DropdownMenuItem>
                  );
                }
                if (elemento.tipo === 'copiar') {
                  return (
                    <DropdownMenuItem key={`${elemento.etiqueta}-copiar`} onSelect={() => copiar(elemento.valor, elemento.aviso)}>
                      {icono}
                      {elemento.etiqueta}
                    </DropdownMenuItem>
                  );
                }
                return (
                  <DropdownMenuItem key={elemento.etiqueta} variant={elemento.peligro ? 'destructive' : 'default'} onSelect={() => elemento.onClick()}>
                    {icono}
                    {elemento.etiqueta}
                  </DropdownMenuItem>
                );
              })}
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
