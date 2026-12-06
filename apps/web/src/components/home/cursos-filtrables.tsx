'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ToggleGroup } from 'radix-ui';
import { ArrowRight, MessageCircle } from 'lucide-react';
import type { CursoPublico } from '@/lib/horus-api';
import { CONTACT_INFO } from '@/data/contactos';
import { cn } from '@/lib/utils';
import { SelloTejido } from './tejido';

const MAXIMO = 3;
const TODOS = 'todos';

const MODALIDADES: Record<CursoPublico['modalidad'], string> = {
  presencial: 'Presencial',
  semipresencial: 'Semipresencial',
  virtual: 'Virtual',
  hibrido: 'Híbrido',
};

function fechaCorta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const fecha = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return null;
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }).format(fecha);
}

/**
 * Cursos de la portada con filtro por modalidad (Radix ToggleGroup, propuesta B). El filtro solo aparece si hay cursos
 * de al menos dos modalidades y solo ofrece las que existen. Si quedan menos de tres, la última casilla invita a
 * consultar en vez de dejar un hueco.
 */
export function CursosFiltrables({ cursos }: { cursos: CursoPublico[] }) {
  const [modalidad, setModalidad] = useState<string>(TODOS);

  const modalidades = useMemo(
    () => (Object.keys(MODALIDADES) as CursoPublico['modalidad'][]).filter((m) => cursos.some((c) => c.modalidad === m)),
    [cursos],
  );

  const visibles = (modalidad === TODOS ? cursos : cursos.filter((c) => c.modalidad === modalidad)).slice(0, MAXIMO);
  const opciones = [{ valor: TODOS, etiqueta: 'Todos' }, ...modalidades.map((m) => ({ valor: m, etiqueta: MODALIDADES[m] }))];

  return (
    <div>
      {modalidades.length > 1 && (
        <ToggleGroup.Root
          type="single"
          value={modalidad}
          onValueChange={(valor) => valor && setModalidad(valor)}
          aria-label="Filtrar cursos por modalidad"
          className="mb-8 flex flex-wrap gap-2"
        >
          {opciones.map((opcion) => (
            <ToggleGroup.Item
              key={opcion.valor}
              value={opcion.valor}
              className="min-h-11 rounded-md border border-ink/20 bg-white px-4 text-sm font-semibold text-ink transition-colors duration-200 hover:border-ink data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:text-white"
            >
              {opcion.etiqueta}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      )}

      <p aria-live="polite" className="sr-only">
        {visibles.length === 1 ? 'Se muestra 1 curso' : `Se muestran ${visibles.length} cursos`}
      </p>

      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {visibles.map((curso) => (
          <li key={`${curso.titulo}-${curso.vigente_desde}`}>
            <TarjetaCurso curso={curso} />
          </li>
        ))}
        {visibles.length < MAXIMO && (
          <li className={cn(visibles.length === 2 && 'md:col-span-2 lg:col-span-1')}>
            <CasillaConsulta />
          </li>
        )}
      </ul>
    </div>
  );
}

function TarjetaCurso({ curso }: { curso: CursoPublico }) {
  const inicio = fechaCorta(curso.fecha_inicio);
  const sinImagen = !curso.imagen_url;
  const datos = [
    inicio && !sinImagen ? { termino: 'Inicio', valor: inicio } : null,
    curso.duracion ? { termino: 'Duración', valor: curso.duracion } : null,
    curso.horario ? { termino: 'Horario', valor: curso.horario } : null,
  ].filter((d): d is { termino: string; valor: string } => d !== null);

  // Como en /educacion/cursos: la imagen se recorta a 16:10 y los datos y el enlace van anclados abajo, para que las
  // tarjetas de una fila queden alineadas aunque cambien la imagen o el largo del resumen.
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-md border border-hilo bg-white shadow-reposo">
      <div className="relative aspect-[16/10] overflow-hidden bg-ink">
        {curso.imagen_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen servida por Laravel, igual que en /educacion/cursos
          <img src={curso.imagen_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          // Sin foto: la fecha de inicio es la protagonista, sobre el campo azul con la lista fina de oro.
          <div className="flex h-full flex-col justify-end p-6 text-white">
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 listas-fina" />
            {inicio ? (
              <>
                <p className="text-sm text-sobre-tinta">Inicio</p>
                <p className="mt-1 font-heading text-3xl font-extrabold tracking-[-0.02em] tabular-nums">{inicio}</p>
              </>
            ) : (
              <SelloTejido className="h-10 w-10" />
            )}
          </div>
        )}
        <span className="absolute left-4 top-4 rounded-sm bg-white px-2.5 py-1 text-xs font-semibold text-ink shadow-reposo">
          {MODALIDADES[curso.modalidad] ?? 'Presencial'}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-heading text-xl font-bold leading-snug text-ink text-balance">{curso.titulo}</h3>
        <p className="mt-3 mb-5 line-clamp-3 text-[0.95rem] leading-relaxed text-tinta-suave">{curso.resumen}</p>

        {datos.length > 0 && (
          <dl className="mt-auto grid gap-2 border-t border-hilo pt-4 text-sm">
            {datos.map((d) => (
              <div key={d.termino} className="flex gap-3">
                <dt className="w-20 shrink-0 text-tinta-suave">{d.termino}</dt>
                <dd className="font-medium text-ink">{d.valor}</dd>
              </div>
            ))}
          </dl>
        )}

        <Link
          href="/educacion/cursos"
          className={cn('inline-flex items-center gap-2 pt-6 text-sm font-semibold text-ink underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-ink', datos.length === 0 && 'mt-auto')}
        >
          Ver detalles e inscripción
          <span className="sr-only">: {curso.titulo}</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}

/** Casilla de consulta cuando hay menos de tres cursos: mismo texto que el estado vacío, sin datos nuevos. */
function CasillaConsulta() {
  return (
    <div className="flex h-full flex-col justify-between gap-8 rounded-md border-2 border-dashed border-ink/20 p-6 sm:p-8">
      <div>
        <SelloTejido tono="tinta" className="h-8 w-8" />
        <h3 className="mt-6 font-heading text-xl font-bold leading-snug text-ink">¿No encuentras tu curso?</h3>
        <p className="mt-2 leading-relaxed text-tinta-suave">
          Escríbenos y te contamos qué cursos y capacitaciones se abrirán próximamente.
        </p>
      </div>
      <a
        href={CONTACT_INFO.socials.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-2 self-start rounded-md bg-ink px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-ink-light"
      >
        <MessageCircle aria-hidden="true" className="h-4 w-4" />
        Consultar por WhatsApp
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </div>
  );
}
