'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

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
 * Pestañas limpias y accesibles para dividir pantallas de detalle extensas (p. ej. Ediciones)
 * sin obligar a recorrer una sábana vertical de módulos.
 */
export function Pestanas({ elementos, inicial, etiquetaAria = 'Secciones', cabeceraFija }: PestanasProps) {
  const prefijo = useId();
  const validos = elementos.filter(Boolean);
  const [activa, setActiva] = useState<string>(inicial ?? validos[0]?.id ?? '');
  const actual = validos.find((e) => e.id === activa) ?? validos[0];
  const botonesRef = useRef<Array<HTMLButtonElement | null>>([]);

  if (!actual) return null;

  const fija = cabeceraFija !== undefined;

  function elegir(id: string, boton: HTMLButtonElement | null) {
    setActiva(id);
    if (!fija || !boton) return;
    // Cada pestaña empieza arriba, y la elegida queda a la vista cuando la fila se desliza en el celular.
    const cuerpo = boton.closest('[data-cuerpo-dialogo]');
    if (cuerpo) cuerpo.scrollTop = 0;
    boton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function alPulsarTecla(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
    let destino: number | null = null;
    if (evento.key === 'ArrowRight') destino = (indice + 1) % validos.length;
    else if (evento.key === 'ArrowLeft') destino = (indice - 1 + validos.length) % validos.length;
    else if (evento.key === 'Home') destino = 0;
    else if (evento.key === 'End') destino = validos.length - 1;
    if (destino === null) return;
    evento.preventDefault();
    const siguiente = validos[destino];
    const boton = botonesRef.current[destino] ?? null;
    if (siguiente) {
      elegir(siguiente.id, boton);
      boton?.focus();
    }
  }

  const lista = (
    <div
      role="tablist"
      aria-label={etiquetaAria}
      // Mismo aspecto que `PestanasEnlace`: subrayado, en una fila que se desliza en el celular.
      className={fija ? '-mb-px flex gap-1 overflow-x-auto print:hidden' : 'flex gap-1 overflow-x-auto border-b border-border print:hidden'}
    >
      {validos.map((el, indice) => {
        const seleccionada = el.id === actual.id;
        const estilo = seleccionada ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground';
        const estiloInsignia = seleccionada ? 'bg-primary-soft text-primary' : 'bg-muted text-muted-foreground';
        return (
          <button
            key={el.id}
            ref={(nodo) => {
              botonesRef.current[indice] = nodo;
            }}
            type="button"
            role="tab"
            tabIndex={seleccionada ? 0 : -1}
            aria-selected={seleccionada}
            aria-controls={`${prefijo}-panel-${el.id}`}
            id={`${prefijo}-tab-${el.id}`}
            onClick={(evento) => elegir(el.id, evento.currentTarget)}
            onKeyDown={(evento) => alPulsarTecla(evento, indice)}
            className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:-outline-offset-2 ${estilo}`}
          >
            <span>{el.etiqueta}</span>
            {el.insignia !== undefined ? (
              <span className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs leading-5 tabular ${estiloInsignia}`}>
                {el.insignia}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {fija ? (
        // `-top-4` y los márgenes negativos anulan el relleno del cuerpo del diálogo (px-5 py-4).
        <div className="sticky -top-4 z-20 -mx-5 -mt-4 border-b border-border bg-card px-5 pt-4">
          {cabeceraFija}
          {lista}
        </div>
      ) : (
        lista
      )}

      <div role="tabpanel" id={`${prefijo}-panel-${actual.id}`} aria-labelledby={`${prefijo}-tab-${actual.id}`}>
        {actual.contenido}
      </div>
    </div>
  );
}
