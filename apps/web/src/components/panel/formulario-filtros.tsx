'use client';

import Form from 'next/form';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ESPERA_BUSQUEDA_MS } from '@/lib/panel/reglas';
import { cn } from '@/lib/utils';

interface EstadoFormFiltros {
  formId: string;
  abierto: boolean;
}

const ContextoFormFiltros = createContext<EstadoFormFiltros | null>(null);

const CLAVES_BUSQUEDA_DIRECTA = new Set(['page', 'busqueda', 'usuario', 'q']);

function CamposUrlPreservados({ clavesOcultas }: { clavesOcultas: readonly string[] }) {
  const ctx = useContext(ContextoFormFiltros);
  const searchParams = useSearchParams();

  if (!ctx || ctx.abierto) return null;

  const ocultas = new Set(clavesOcultas);
  const pares: Array<[string, string]> = [];
  searchParams.forEach((valor, clave) => {
    if (!valor || CLAVES_BUSQUEDA_DIRECTA.has(clave) || ocultas.has(clave)) return;
    pares.push([clave, valor]);
  });

  return (
    <>
      {pares.map(([clave, valor]) => (
        <input key={clave} type="hidden" name={clave} value={valor} />
      ))}
    </>
  );
}

/**
 * Formulario GET de los filtros que se aplica solo: selectores, casillas y fechas al cambiar; la búsqueda tras una pausa
 * al escribir. Sigue siendo un formulario normal (Enter también lo envía), así que los valores viajan por la URL y
 * Laravel aplica su lista blanca.
 */
export function FormularioFiltrosAuto({
  ruta,
  clavesOcultas = [],
  className,
  children,
}: {
  ruta: string;
  clavesOcultas?: readonly string[];
  className?: string;
  children: ReactNode;
}) {
  const formId = useId();
  const formulario = useRef<HTMLFormElement>(null);
  const temporizador = useRef<number | null>(null);
  const [abierto, setAbierto] = useState(false);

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
    <ContextoFormFiltros.Provider value={{ formId, abierto }}>
      <ContextoPopoverFiltros.Provider value={{ abierto, setAbierto }}>
        <Form
          id={formId}
          ref={formulario}
          action={ruta}
          className={className}
          onChange={alCambiar}
          onSubmit={() => {
            if (temporizador.current !== null) window.clearTimeout(temporizador.current);
          }}
        >
          <Suspense fallback={null}>
            <CamposUrlPreservados clavesOcultas={clavesOcultas} />
          </Suspense>
          {children}
        </Form>
      </ContextoPopoverFiltros.Provider>
    </ContextoFormFiltros.Provider>
  );
}

const ContextoPopoverFiltros = createContext<{ abierto: boolean; setAbierto: (v: boolean) => void } | null>(null);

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

/** Select conectado al formulario padre vía `form={formId}` (compatible con Portal de Radix). */
export function SelectFiltroAuto(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const ctx = useContext(ContextoFormFiltros);
  return <select form={ctx?.formId} {...props} />;
}

/** Input de fecha conectado al formulario padre vía `form={formId}` (compatible con Portal de Radix). */
export function InputFechaAuto(props: InputHTMLAttributes<HTMLInputElement>) {
  const ctx = useContext(ContextoFormFiltros);
  return <input form={ctx?.formId} {...props} />;
}

/**
 * Botón único «Filtros» en escritorio y móvil: abre un Popover de Radix UI con una grilla ordenada de 2 columnas
 * para filtros y una sección separada para «Orden y visualización», sin empujar ni desordenar la tabla.
 */
export function PopoverFiltros({
  activos,
  rutaLimpiar,
  hayFiltros,
  filtros,
  opcionesVista,
}: {
  activos: number;
  rutaLimpiar: string;
  hayFiltros: boolean;
  filtros?: ReactNode;
  opcionesVista?: ReactNode;
}) {
  const popoverCtx = useContext(ContextoPopoverFiltros);
  const [abiertoLocal, setAbiertoLocal] = useState(false);
  const abierto = popoverCtx?.abierto ?? abiertoLocal;
  const setAbierto = popoverCtx?.setAbierto ?? setAbiertoLocal;

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={activos > 0 ? 'secondary' : 'outline'}
          className="h-9 gap-2 px-3 font-medium"
          aria-label={activos > 0 ? `Filtros (${activos} activos)` : 'Filtros'}
        >
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>Filtros</span>
          {activos > 0 ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs leading-none font-medium text-primary-foreground tabular">
              {activos}
            </span>
          ) : null}
          <ChevronDown className={cn('size-4 text-muted-foreground transition-transform duration-150', abierto && 'rotate-180')} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-[min(calc(100vw-2rem),32rem)] p-4">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
          <span className="text-sm font-semibold text-foreground">Filtros</span>
          <div className="flex items-center gap-1">
            {hayFiltros ? (
              <Button asChild variant="link" size="sm" className="h-auto px-2 py-1 text-xs">
                <Link href={rutaLimpiar} onClick={() => setAbierto(false)}>
                  Limpiar
                </Link>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar filtros"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {filtros ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filtros}
          </div>
        ) : null}

        {opcionesVista ? (
          <div className={cn(filtros ? 'mt-4 border-t border-border pt-3' : 'mt-3')}>
            <p className="mb-2.5 text-xs font-medium text-muted-foreground">Orden y visualización</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {opcionesVista}
            </div>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
