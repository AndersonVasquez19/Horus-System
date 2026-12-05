'use client';

import Link from 'next/link';
import { Accordion } from 'radix-ui';
import { ArrowRight, Plus } from 'lucide-react';
import { FAQS } from '@/data/faqs';

/** Las preguntas sobre cursos y certificados que más se acercan a la inscripción; el resto sigue en la página de FAQ. */
const SELECCION = ['faq-1', 'faq-2', 'faq-3', 'faq-5'];

/**
 * Preguntas frecuentes del cierre (Radix Accordion, propuesta B): respuestas publicadas en `data/faqs.ts`, sin texto
 * nuevo. Una abierta a la vez; el contenido sigue en el HTML aunque esté cerrado.
 */
export function PreguntasInicio() {
  const preguntas = SELECCION.map((id) => FAQS.find((faq) => faq.id === id)).filter((faq) => faq !== undefined);

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-16">
      <div className="lg:col-span-4">
        <h3 className="font-heading text-2xl font-bold leading-tight sm:text-3xl">Preguntas frecuentes</h3>
        <Link
          href="/legales/preguntas-frecuentes"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-white"
        >
          Ver todas las preguntas
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 text-gold" />
        </Link>
      </div>

      <Accordion.Root type="single" collapsible className="mt-8 border-t border-gold/50 lg:col-span-8 lg:mt-0">
        {preguntas.map((faq) => (
          <Accordion.Item key={faq.id} value={faq.id} className="border-b border-white/12">
            <Accordion.Header>
              <Accordion.Trigger className="group/pregunta flex min-h-16 w-full items-center justify-between gap-6 py-5 text-left font-heading text-lg font-bold leading-snug transition-colors hover:text-gold-light">
                {faq.question}
                <Plus
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-gold transition-transform duration-300 ease-[var(--ease-salida)] group-data-[state=open]/pregunta:rotate-45"
                />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content forceMount className="acordeon-contenido data-[state=closed]:hidden">
              <p className="max-w-[65ch] pb-6 leading-relaxed text-sobre-tinta">{faq.answer}</p>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </div>
  );
}
