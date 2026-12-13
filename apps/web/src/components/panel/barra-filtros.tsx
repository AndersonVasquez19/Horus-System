import Link from 'next/link';
import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { TAMANOS_PAGINA } from '@/lib/panel/reglas';
import { cn } from '@/lib/utils';
import { contarFiltrosPanel } from './filtros-util';
import {
  FormularioFiltrosAuto,
  InputBusquedaAuto,
  InputFechaAuto,
  PopoverFiltros,
  SelectFiltroAuto,
} from './formulario-filtros';

/*
 * Barra de filtros única del panel. La búsqueda va siempre a la vista; todos los demás filtros, orden y tamaño de
 * página se agrupan de forma ordenada en un solo botón «Filtros» (Popover de Radix UI). Debajo, los filtros aplicados
 * como fichas quitables. Todo el estado vive en la URL.
 */

/** Clases de un control de filtro (select, fecha, búsqueda). Iguales a `Input` de shadcn. */
export const CLASE_CONTROL =
  'h-9 rounded-control border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-[border-color] duration-150 outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring';

export interface FiltroAplicado {
  /** «Estado: Pendiente». */
  etiqueta: string;
  /** URL del listado sin este filtro. */
  quitar: string;
}

interface BarraFiltrosProps {
  ruta: string;
  /** Destino de «Limpiar filtros» (por omisión, la ruta sin consulta). */
  rutaLimpiar?: string;
  /** El campo de búsqueda (`CampoBusqueda`), que siempre permanece a la vista. */
  busqueda?: ReactNode;
  /** Filtros aplicados, para mostrarlos como fichas. */
  aplicados?: readonly FiltroAplicado[];
  /** Parámetros que el formulario no muestra pero conserva (p. ej. `estado` de pestaña o `tipo` de reporte). */
  ocultos?: Record<string, string>;
  /** Acciones a la derecha de la barra (exportar, marcar atendidos). */
  acciones?: ReactNode;
  /** Controles de orden y visualización (`Ordenar por`, `Por página`) agrupados al pie del popover. */
  opcionesVista?: ReactNode;
  /** Filtros de datos (selectores y rangos de fecha) agrupados en la grilla principal del popover. */
  children?: ReactNode;
}

export function BarraFiltros({
  ruta,
  rutaLimpiar,
  busqueda,
  aplicados = [],
  ocultos = {},
  acciones,
  opcionesVista,
  children,
}: BarraFiltrosProps) {
  const hayFiltros = aplicados.length > 0;
  const activosPanel = contarFiltrosPanel(aplicados);
  const tienePopover = Boolean(children) || Boolean(opcionesVista);

  return (
    <div className="mb-4 space-y-3 print:hidden">
      <FormularioFiltrosAuto ruta={ruta} clavesOcultas={Object.keys(ocultos)} className="flex flex-wrap items-center gap-2.5">
        {Object.entries(ocultos).map(([nombre, valor]) => (valor !== '' ? <input key={nombre} type="hidden" name={nombre} value={valor} /> : null))}
        {busqueda}
        {tienePopover ? (
          <PopoverFiltros
            activos={activosPanel}
            rutaLimpiar={rutaLimpiar ?? ruta}
            hayFiltros={hayFiltros}
            filtros={children}
            opcionesVista={opcionesVista}
          />
        ) : null}
        {/* Se aplica solo; el botón queda para Enter y como respaldo accesible. */}
        <button type="submit" className="sr-only">Aplicar filtros</button>
        {acciones ? <div className="ml-auto flex items-center gap-2">{acciones}</div> : null}
      </FormularioFiltrosAuto>

      {hayFiltros ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtros aplicados" role="group">
          {aplicados.map((filtro) => (
            <Link
              key={filtro.etiqueta}
              href={filtro.quitar}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-border-strong bg-card pr-1.5 pl-2.5 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-accent"
              aria-label={`Quitar filtro ${filtro.etiqueta}`}
            >
              {filtro.etiqueta}
              <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
          <Button asChild variant="link" size="sm" className="text-xs">
            <Link href={rutaLimpiar ?? ruta}>Limpiar filtros</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Rotulo({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-muted-foreground">
      {children}
    </label>
  );
}

export function CampoBusqueda({ nombre = 'q', valor, marcador, etiqueta = 'Buscar', className }: { nombre?: string; valor: string; marcador: string; etiqueta?: string; className?: string }) {
  return (
    <div className={cn('min-w-56 flex-1 sm:max-w-sm', className)}>
      <label htmlFor={nombre} className="sr-only">{etiqueta}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
        <InputBusquedaAuto id={nombre} name={nombre} valor={valor} placeholder={marcador} className={cn(CLASE_CONTROL, 'w-full pl-9 placeholder:text-subtle-foreground')} />
      </div>
    </div>
  );
}

export function SelectorFiltro({ nombre, etiqueta, valor, opciones, todos = 'Todos', className }: {
  nombre: string;
  etiqueta: string;
  valor: string;
  opciones: Record<string, string>;
  /** Texto de la opción vacía; `null` para no ofrecerla. */
  todos?: string | null;
  className?: string;
}) {
  return (
    <div className="min-w-0">
      <Rotulo htmlFor={nombre}>{etiqueta}</Rotulo>
      <SelectFiltroAuto key={valor} id={nombre} name={nombre} defaultValue={valor} className={cn(CLASE_CONTROL, 'w-full pr-8', className)}>
        {todos !== null ? <option value="">{todos}</option> : null}
        {Object.entries(opciones).map(([clave, texto]) => (
          <option key={clave} value={clave}>{texto}</option>
        ))}
      </SelectFiltroAuto>
    </div>
  );
}

export function CampoFecha({ nombre, etiqueta, valor, min, max }: { nombre: string; etiqueta: string; valor: string; min?: string; max?: string }) {
  return (
    <div className="min-w-0">
      <Rotulo htmlFor={nombre}>{etiqueta}</Rotulo>
      <InputFechaAuto key={valor} id={nombre} name={nombre} type="date" defaultValue={valor} min={min} max={max} className={cn(CLASE_CONTROL, 'w-full tabular')} />
    </div>
  );
}

/** Mantiene el par «Desde / Hasta» siempre emparejado lado a lado en la grilla de 2 columnas del popover. */
export function RangoFechas({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2">{children}</div>;
}

export function SelectorPorPagina({ valor }: { valor: string }) {
  const opciones = Object.fromEntries(TAMANOS_PAGINA.map((n) => [n, n]));
  return <SelectorFiltro nombre="per_page" etiqueta="Por página" valor={(TAMANOS_PAGINA as readonly string[]).includes(valor) ? valor : TAMANOS_PAGINA[0]} todos={null} opciones={opciones} />;
}
