'use client';

import Form from 'next/form';
import { useEffect, useRef, type ChangeEvent, type ReactNode } from 'react';

/** Espera tras la última tecla en un campo de búsqueda antes de aplicar (igual que el filtro de Matrículas). */
const ESPERA_BUSQUEDA_MS = 380;

/**
 * Formulario GET de los filtros que se aplica solo: selectores, casillas y fechas al cambiar; la búsqueda tras una pausa
 * al escribir. Sigue siendo un formulario normal (Enter o el botón también lo envían), así que los valores llegan a Laravel
 * por la URL y pasan por su lista blanca como siempre.
 */
export function FormularioFiltrosAuto({ ruta, className, children }: { ruta: string; className: string; children: ReactNode }) {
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
    <Form ref={formulario} action={ruta} className={className} onChange={alCambiar} onSubmit={() => {
      if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    }}>
      {children}
    </Form>
  );
}

/**
 * Input de búsqueda sincronizado sin desmontar (`key`): mantiene el foco y el cursor mientras el usuario escribe y
 * la búsqueda se envía automáticamente, y se actualiza al navegar externamente (p. ej. «Limpiar filtros»).
 */
export function InputBusquedaAuto({
  id,
  name,
  valor,
  placeholder,
  className,
}: {
  id: string;
  name: string;
  valor: string;
  placeholder: string;
  className: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.value !== valor) {
      el.value = valor;
    }
  }, [valor]);

  return (
    <input
      ref={ref}
      id={id}
      name={name}
      type="search"
      defaultValue={valor}
      placeholder={placeholder}
      maxLength={200}
      className={className}
    />
  );
}
