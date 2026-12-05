'use client';

import Form from 'next/form';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ESPERA_BUSQUEDA_MS } from '@/lib/panel/reglas';
import { cn } from '@/lib/utils';

/**
 * Formulario GET de los filtros que se aplica solo: selectores, casillas y fechas al cambiar; la búsqueda tras una pausa
 * al escribir. Sigue siendo un formulario normal (Enter también lo envía), así que los valores viajan por la URL y
 * Laravel aplica su lista blanca.
 */
export function FormularioFiltrosAuto({ ruta, className, children }: { ruta: string; className?: string; children: ReactNode }) {
  const formulario = useRef<HTMLFormElement>(null);
  const temporizador = useRef<number | null>(null);

  useEffect(() => () => {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
  }, []);

  function enviar() {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = null;
    formulario.current?.requestSubmit();
  }

  function alCambiar(evento: ChangeEvent<HTMLFormElement>) {
    const objetivo = evento.target as unknown as HTMLInputElement | HTMLSelectElement;
    if (objetivo instanceof HTMLInputElement && objetivo.type === 'search') {
      if (temporizador.current !== null) window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(enviar, ESPERA_BUSQUEDA_MS);
      return;
    }
    // Una fecha a medio escribir no se envía: el navegador la deja vacía hasta que es válida.
    if (objetivo instanceof HTMLInputElement && objetivo.type === 'date' && objetivo.value === '' && objetivo.validity.badInput) return;
    enviar();
  }

  return (
    <Form
      ref={formulario}
      action={ruta}
      className={className}
      onChange={alCambiar}
      onSubmit={() => {
        if (temporizador.current !== null) window.clearTimeout(temporizador.current);
      }}
    >
      {children}
    </Form>
  );
}

/**
 * Búsqueda sincronizada sin desmontar: conserva el foco y el cursor mientras se escribe y se actualiza cuando la URL
 * cambia desde fuera (p. ej. «Limpiar filtros»).
 */
export function InputBusquedaAuto({ id, name, valor, placeholder, className }: { id: string; name: string; valor: string; placeholder: string; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.value !== valor) el.value = valor;
  }, [valor]);

  return <input ref={ref} id={id} name={name} type="search" defaultValue={valor} placeholder={placeholder} maxLength={200} className={className} />;
}

/**
 * En pantallas anchas es transparente (`display: contents`): los filtros se reparten en la barra. En el celular quedan
 * plegados tras «Filtros» para que el listado se vea primero; plegados siguen dentro del formulario.
 */
export function PliegueFiltros({ activos, children }: { activos: number; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-controls={id}
        className="flex h-9 items-center gap-2 rounded-control border border-border-strong bg-card px-3 text-sm font-medium text-foreground md:hidden"
      >
        <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        Filtros
        {activos > 0 ? (
          <span className="rounded-full bg-primary px-1.5 text-xs leading-5 font-medium text-primary-foreground tabular">{activos}</span>
        ) : null}
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform duration-150', abierto && 'rotate-180')} aria-hidden="true" />
      </button>
      <div id={id} className={cn('w-full flex-wrap items-end gap-3 md:contents', abierto ? 'flex' : 'hidden')}>
        {children}
      </div>
    </>
  );
}
