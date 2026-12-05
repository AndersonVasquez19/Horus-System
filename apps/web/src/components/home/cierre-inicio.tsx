import Link from 'next/link';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { CONTACT_INFO } from '@/data/contactos';
import { PASOS_INSCRIPCION } from '@/data/inicio';
import { PreguntasInicio } from './preguntas-inicio';
import { FranjaManta } from './tejido';

/**
 * Cierre de la portada: cómo inscribirse (los pasos reales: elegir, escribir, coordinar), las dos acciones y las
 * preguntas frecuentes que resuelven dudas justo antes de escribir.
 */
export function CierreInicio() {
  return (
    <section aria-labelledby="cierre-titulo" className="bg-ink text-white">
      <FranjaManta conTrama />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:py-28">
        <div className="lg:col-span-6">
          <h2
            id="cierre-titulo"
            className="font-heading text-[clamp(2.25rem,5vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance"
          >
            Da el siguiente paso en tu formación
          </h2>
          <p className="mt-6 max-w-[50ch] text-base leading-relaxed text-sobre-tinta sm:text-lg">
            Revisa los cursos disponibles o escríbenos: te orientamos sobre cursos, capacitaciones y asesoramiento
            educativo.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/educacion/cursos"
              className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-white px-6 py-3.5 text-[0.95rem] font-semibold text-ink transition-colors hover:bg-gold-light"
            >
              Ver cursos disponibles
              <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href={CONTACT_INFO.socials.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 rounded-md border border-gold px-6 py-3.5 text-[0.95rem] font-semibold text-white transition-colors hover:bg-gold hover:text-ink-dark"
            >
              <MessageCircle aria-hidden="true" className="h-4 w-4" />
              Escríbenos por WhatsApp
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-6 lg:pt-3">
          <h3 className="font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold">Cómo inscribirte</h3>
          <ol className="mt-5 border-t border-gold/50">
            {PASOS_INSCRIPCION.map((paso, i) => (
              <li key={paso.titulo} className="grid grid-cols-[3rem_1fr] items-baseline gap-4 border-b border-white/12 py-6">
                <span className="font-heading text-2xl font-extrabold tabular-nums text-gold">{i + 1}</span>
                <div>
                  <p className="font-heading text-lg font-bold">{paso.titulo}</p>
                  <p className="mt-1 leading-relaxed text-sobre-tinta">{paso.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="border-t border-white/12 pt-12 lg:col-span-12 lg:pt-16">
          <PreguntasInicio />
        </div>
      </div>
    </section>
  );
}
