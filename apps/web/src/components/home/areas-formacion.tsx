'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Tabs } from 'radix-ui';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { AREAS_FORMACION, PROGRAMAS_CAPACITACION, type AreaFormacion } from '@/data/inicio';
import { CONTACT_INFO } from '@/data/contactos';
import { FranjaManta } from './tejido';

/**
 * Áreas de formación en un solo campo azul (propuesta B, 05/12/2026): Cursos, Capacitaciones y Asesoramiento como un
 * índice de pestañas (Radix Tabs, flechas arriba/abajo, Inicio/Fin). Reúne lo que antes repetían tres secciones. Los
 * tres paneles se montan siempre (`forceMount`) y solo se ocultan, para que su texto siga en el HTML.
 */
export function AreasFormacion() {
  return (
    <section aria-labelledby="areas-titulo" className="bg-ink text-white">
      <FranjaManta />
      <Tabs.Root
        defaultValue={AREAS_FORMACION[0].id}
        orientation="vertical"
        className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:py-28"
      >
        <div className="lg:col-span-4">
          <h2
            id="areas-titulo"
            className="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-balance"
          >
            Áreas de formación
          </h2>
          <p className="mt-4 max-w-[42ch] text-base leading-relaxed text-sobre-tinta sm:text-lg">
            Elige cómo quieres seguir aprendiendo: un curso, una capacitación para ti o tu equipo, o asesoramiento para
            tu trabajo académico.
          </p>

          <Tabs.List aria-label="Áreas de formación" className="mt-10 flex flex-col border-t border-white/15">
            {AREAS_FORMACION.map((area) => (
              <Tabs.Trigger
                key={area.id}
                value={area.id}
                className="group/area flex min-h-16 items-center justify-between gap-4 border-b border-white/15 py-4 text-left font-heading text-xl font-bold text-sobre-tinta transition-colors duration-200 hover:text-white data-[state=active]:text-white sm:text-2xl"
              >
                <span className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-0 bg-gold transition-[width] duration-300 ease-[var(--ease-salida)] group-data-[state=active]/area:w-8"
                  />
                  {area.titulo}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-gold opacity-0 transition-opacity duration-200 group-hover/area:opacity-60 group-data-[state=active]/area:opacity-100"
                />
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </div>

        <div className="lg:col-span-8">
          {AREAS_FORMACION.map((area) => (
            <Tabs.Content
              key={area.id}
              value={area.id}
              forceMount
              className="data-[state=inactive]:hidden focus-visible:outline-offset-8"
            >
              <PanelArea area={area} />
            </Tabs.Content>
          ))}
        </div>
      </Tabs.Root>
    </section>
  );
}

function PanelArea({ area }: { area: AreaFormacion }) {
  return (
    <div className="grid gap-8">
      <div className="relative bg-ink-dark p-1.5">
        <div aria-hidden="true" className="absolute inset-x-1.5 -top-1.5 h-1.5 listas-fina" />
        <div className="relative aspect-[16/9] overflow-hidden bg-ink-dark">
          <Image
            src={area.imagen}
            alt=""
            fill
            sizes="(min-width: 1024px) 56vw, 100vw"
            className="object-cover"
            style={{ objectPosition: area.posicion }}
          />
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-7">
          <h3 className="font-heading text-2xl font-extrabold leading-tight tracking-[-0.02em] sm:text-3xl">{area.titulo}</h3>
          <p className="mt-3 max-w-[52ch] leading-relaxed text-sobre-tinta sm:text-lg">{area.descripcion}</p>
          {area.id === 'asesoramiento' && (
            <p className="mt-3 max-w-[52ch] leading-relaxed text-sobre-tinta">
              Contamos con profesionales con experiencia en asesoramiento, que te orientan en el desarrollo de tus
              proyectos personales y profesionales.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 md:col-span-5 md:items-start md:pt-2">
          <Link
            href={area.href}
            className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-gold px-6 py-3.5 text-[0.95rem] font-semibold text-ink-dark transition-colors duration-200 hover:bg-gold-light"
          >
            {area.accion}
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
          {area.id === 'asesoramiento' && (
            <a
              href={CONTACT_INFO.socials.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 rounded-md border border-white/25 px-6 py-3.5 text-[0.95rem] font-semibold text-white transition-colors duration-200 hover:border-gold hover:bg-white/5"
            >
              <MessageCircle aria-hidden="true" className="h-4 w-4" />
              Solicitar información
              <span className="sr-only"> por WhatsApp (se abre en una pestaña nueva)</span>
            </a>
          )}
        </div>
      </div>

      {area.id === 'capacitaciones' && (
        <dl className="grid gap-x-8 border-t-2 border-gold sm:grid-cols-2">
          {PROGRAMAS_CAPACITACION.map((programa) => (
            <div key={programa.titulo} className="border-b border-white/15 py-5">
              <dt className="font-heading font-bold leading-snug">{programa.titulo}</dt>
              <dd className="mt-1.5 text-[0.95rem] leading-relaxed text-sobre-tinta">{programa.descripcion}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
