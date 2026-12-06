'use client';

import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CONTROL } from './campo';

export interface OpcionRemota {
  id: number;
  texto: string;
  eliminado?: boolean;
}

interface SelectorRemotoProps {
  etiqueta: string;
  /** Opción elegida (o la inicial de un registro existente). */
  valor: OpcionRemota | null;
  onCambiar: (opcion: OpcionRemota | null) => void;
  /** Busca en el servidor; se llama con una pausa tras teclear. */
  buscar: (texto: string) => Promise<OpcionRemota[] | null>;
  marcador?: string;
  ayuda?: string;
  error?: string;
  deshabilitado?: boolean;
  requerido?: boolean;
  /** Qué decir cuando la búsqueda no devuelve nada (p. ej. por qué un curso no aparece). Por defecto, «Sin resultados.». */
  vacio?: ReactNode;
}

const PAUSA_MS = 300;

/**
 * Selector con búsqueda en el servidor (patrón combobox de WAI-ARIA con lista emergente). Las opciones solo
 * proponen: Laravel vuelve a validar la elección al guardar. Flechas para moverse, Enter para elegir, Escape para
 * cerrar.
 */
export function SelectorRemoto({ etiqueta, valor, onCambiar, buscar, marcador, ayuda, error, deshabilitado = false, requerido = false, vacio = 'Sin resultados.' }: SelectorRemotoProps) {
  const id = useId();
  const idLista = `${id}-lista`;
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const [texto, setTexto] = useState(valor?.texto ?? '');
  const [abierto, setAbierto] = useState(false);
  const [opciones, setOpciones] = useState<OpcionRemota[]>([]);
  const [activa, setActiva] = useState(-1);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [elegidoPrevio, setElegidoPrevio] = useState(valor?.texto);
  const [editandoTexto, setEditandoTexto] = useState(false);
  const buscarRef = useRef(buscar);
  const blurTimer = useRef<number | null>(null);

  useEffect(() => {
    buscarRef.current = buscar;
  }, [buscar]);

  useEffect(() => () => {
    if (blurTimer.current !== null) window.clearTimeout(blurTimer.current);
  }, []);

  // Sincroniza el texto con el valor externo durante el render (patrón de React sin setState en efecto):
  // si el padre selecciona o limpia a `null` desde fuera, se refleja; si fue el usuario al teclear, se conserva lo escrito.
  const textoElegido = valor?.texto;
  if (textoElegido !== elegidoPrevio) {
    setElegidoPrevio(textoElegido);
    if (textoElegido !== undefined) {
      setEditandoTexto(false);
      setTexto(textoElegido);
    } else if (!editandoTexto) {
      setTexto('');
    }
  }

  useEffect(() => {
    if (!abierto) return;
    let cancelado = false;
    const temporizador = window.setTimeout(async () => {
      if (cancelado) return;
      setCargando(true);
      try {
        const resultado = await buscarRef.current(texto === valor?.texto ? '' : texto.trim());
        if (cancelado) return;
        setFallo(resultado === null);
        setOpciones(resultado ?? []);
        setActiva(-1);
      } catch {
        if (cancelado) return;
        setFallo(true);
        setOpciones([]);
        setActiva(-1);
      } finally {
        if (!cancelado) setCargando(false);
      }
    }, PAUSA_MS);
    return () => {
      cancelado = true;
      window.clearTimeout(temporizador);
    };
  }, [abierto, texto, valor]);

  const elegir = (opcion: OpcionRemota) => {
    setEditandoTexto(false);
    onCambiar(opcion);
    setTexto(opcion.texto);
    setAbierto(false);
    setCargando(false);
  };

  const descritoPor = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        {etiqueta}
        {requerido ? <span aria-hidden="true" className="ml-0.5 text-danger-fg">*</span> : null}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={abierto}
          aria-controls={idLista}
          aria-activedescendant={abierto && activa >= 0 ? `${idLista}-${activa}` : undefined}
          aria-required={requerido || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={descritoPor}
          disabled={deshabilitado}
          maxLength={120}
          value={texto}
          placeholder={marcador}
          onChange={(evento) => {
            setEditandoTexto(true);
            setTexto(evento.target.value);
            setAbierto(true);
            if (valor !== null) onCambiar(null);
          }}
          onFocus={() => {
            if (blurTimer.current !== null) {
              window.clearTimeout(blurTimer.current);
              blurTimer.current = null;
            }
            setAbierto(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => {
              blurTimer.current = null;
              setAbierto(false);
            }, 150);
          }}
          onKeyDown={(evento) => {
            if (evento.key === 'ArrowDown') {
              evento.preventDefault();
              setAbierto(true);
              setActiva((actual) => Math.min(actual + 1, opciones.length - 1));
            } else if (evento.key === 'ArrowUp') {
              evento.preventDefault();
              setActiva((actual) => Math.max(actual - 1, 0));
            } else if (evento.key === 'Enter' && abierto && activa >= 0 && opciones[activa]) {
              evento.preventDefault();
              elegir(opciones[activa]);
            } else if (evento.key === 'Escape' && abierto) {
              evento.preventDefault();
              evento.stopPropagation();
              setAbierto(false);
            }
          }}
          className={`${CONTROL} ${
            valor !== null && !deshabilitado ? 'pr-16' : 'pr-10'
          } ${
            error ? 'border-danger-solid' : 'border-input'
          }`}
        />
        <div className="absolute inset-y-0 right-0 flex items-center gap-1 pr-2">
          {valor !== null && !deshabilitado ? (
            <button
              type="button"
              onMouseDown={(evento) => evento.preventDefault()}
              onClick={() => {
                onCambiar(null);
                setTexto('');
                setAbierto(true);
              }}
              aria-label={`Quitar ${etiqueta.toLowerCase()}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-control text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
          <span className="pointer-events-none flex items-center pr-1 text-muted-foreground" aria-hidden="true">
            {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronsUpDown className="h-4 w-4" />}
          </span>
        </div>
      </div>

      {abierto ? (
        <ul id={idLista} role="listbox" aria-label={etiqueta} className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-control border border-border bg-popover py-1 text-sm shadow-raised">
          {opciones.length === 0 ? (
            <li className="px-3 py-2 text-muted-foreground" role="presentation">
              {cargando ? 'Buscando…' : fallo ? 'No se pudieron cargar las opciones.' : vacio}
            </li>
          ) : (
            opciones.map((opcion, indice) => (
              <li
                key={opcion.id}
                id={`${idLista}-${indice}`}
                role="option"
                aria-selected={valor?.id === opcion.id}
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => elegir(opcion)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-accent ${indice === activa ? 'bg-primary-soft' : ''} ${opcion.eliminado ? 'text-muted-foreground' : 'text-foreground'}`}
              >
                <span className="truncate">{opcion.texto}</span>
                {valor?.id === opcion.id ? <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : null}
              </li>
            ))
          )}
        </ul>
      ) : null}

      {ayuda ? <p id={idAyuda} className="mt-1.5 text-xs text-muted-foreground">{ayuda}</p> : null}
      {error ? <p id={idError} role="alert" className="mt-1.5 text-sm text-danger-fg">{error}</p> : null}
    </div>
  );
}
