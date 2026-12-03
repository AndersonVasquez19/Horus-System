import Link from 'next/link';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import type { TonoUi } from './boton';
import { ContenedorFiltros } from './contenedor-filtros';
import { FormularioFiltrosAuto, InputBusquedaAuto } from './formulario-filtros-auto';

/*
 * Barra de filtros de los listados del panel: formulario GET que se aplica solo al cambiar un control (la búsqueda,
 * tras una pausa al escribir), igual que el filtro de Matrículas. Los valores llegan a Laravel, que aplica su lista blanca.
 */

const ESTILOS: Record<TonoUi, { control: string; boton: string }> = {
  academico: {
    control: 'focus:border-academico-700 focus:ring-academico-700/30',
    boton: 'bg-academico-700 hover:bg-academico-800 focus-visible:outline-academico-700',
  },
};

export function claseControl(tono: TonoUi): string {
  return `rounded-lg border border-panel-border bg-panel-surface px-3 py-2 text-sm text-panel-text focus:outline-none focus:ring-4 ${ESTILOS[tono].control}`;
}

interface FiltrosListadoProps {
  tono: TonoUi;
  ruta: string;
  rutaLimpiar?: string;
  hayFiltros: boolean;
  /** Parámetros que el formulario no muestra pero debe conservar al aplicar (p. ej. `sort` o una edición elegida desde otro sitio). */
  ocultos?: Record<string, string>;
  children: ReactNode;
}

export function FiltrosListado({ tono, ruta, rutaLimpiar, hayFiltros, ocultos = {}, children }: FiltrosListadoProps) {
  return (
    <FormularioFiltrosAuto ruta={ruta} className="flex flex-wrap items-end gap-3 rounded-xl border border-panel-border bg-panel-surface p-4 shadow-sm print:hidden">
      {Object.entries(ocultos).map(([nombre, valor]) => (valor !== '' ? <input key={nombre} type="hidden" name={nombre} value={valor} /> : null))}
      <ContenedorFiltros activos={hayFiltros}>
        {children}
        <div className="flex gap-2">
          {/* Se aplica solo; el botón queda para el teclado (Enter) y como respaldo accesible. */}
          <button type="submit" className="sr-only">Aplicar filtros</button>
          {hayFiltros ? (
            <Link href={rutaLimpiar ?? ruta} className={`inline-flex min-h-10 items-center rounded-lg border border-panel-border px-3 py-2 text-sm font-medium text-panel-text hover:bg-panel-bg ${ESTILOS[tono].control}`}>
              Limpiar filtros
            </Link>
          ) : null}
        </div>
      </ContenedorFiltros>
    </FormularioFiltrosAuto>
  );
}

export function CampoBusqueda({ tono, nombre, valor, marcador, etiqueta = 'Buscar' }: { tono: TonoUi; nombre: string; valor: string; marcador: string; etiqueta?: string }) {
  return (
    <div className="min-w-56 flex-1">
      <label htmlFor={nombre} className="mb-1 block text-sm font-medium text-panel-muted">{etiqueta}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-panel-muted" aria-hidden="true" />
        <InputBusquedaAuto id={nombre} name={nombre} valor={valor} placeholder={marcador} className={`${claseControl(tono)} w-full pl-9`} />
      </div>
    </div>
  );
}

export function SelectorFiltro({ tono, nombre, etiqueta, valor, opciones, todos = 'Todos' }: { tono: TonoUi; nombre: string; etiqueta: string; valor: string; opciones: Record<string, string>; todos?: string | null }) {
  return (
    <div>
      <label htmlFor={nombre} className="mb-1 block text-sm font-medium text-panel-muted">{etiqueta}</label>
      <select key={valor} id={nombre} name={nombre} defaultValue={valor} className={claseControl(tono)}>
        {todos !== null ? <option value="">{todos}</option> : null}
        {Object.entries(opciones).map(([clave, texto]) => (
          <option key={clave} value={clave}>{texto}</option>
        ))}
      </select>
    </div>
  );
}

export function CampoFecha({ tono, nombre, etiqueta, valor, min, max }: { tono: TonoUi; nombre: string; etiqueta: string; valor: string; min?: string; max?: string }) {
  return (
    <div>
      <label htmlFor={nombre} className="mb-1 block text-sm font-medium text-panel-muted">{etiqueta}</label>
      <input key={valor} id={nombre} name={nombre} type="date" defaultValue={valor} min={min} max={max} className={claseControl(tono)} />
    </div>
  );
}

export function SelectorPorPagina({ tono, valor }: { tono: TonoUi; valor: string }) {
  return (
    <SelectorFiltro
      tono={tono}
      nombre="per_page"
      etiqueta="Por página"
      valor={['20', '50', '100'].includes(valor) ? valor : '20'}
      todos={null}
      opciones={{ '20': '20', '50': '50', '100': '100' }}
    />
  );
}

/** Primer valor de un parámetro de búsqueda. */
export function parametro(parametros: Record<string, string | string[] | undefined>, nombre: string): string {
  const dato = parametros[nombre];
  return (Array.isArray(dato) ? dato[0] : dato) ?? '';
}
