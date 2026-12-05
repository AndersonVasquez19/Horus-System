import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BENEFICIOS } from '@/data/inicio';
import { LogosConvenios } from './logos-convenios';
import { SelloTejido } from './tejido';

/**
 * Quiénes somos, en corto (propuesta B, 05/12/2026): la orientación educativa, los cuatro motivos para formarse (antes
 * una sección aparte) y los convenios como logos. El detalle de cada convenio sigue en su sección; aquí solo se
 * nombra, para no repetir la lista.
 */
export function Presentacion() {
  return (
    <section aria-labelledby="presentacion-titulo" className="superficie-clara bg-niebla">
      <div className="mx-auto grid max-w-7xl gap-14 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:py-28">
        <div className="lg:col-span-7">
          <SelloTejido tono="tinta" className="mb-8 h-8 w-8" />
          <h2
            id="presentacion-titulo"
            className="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          >
            Una empresa cajamarquina dedicada a la formación
          </h2>
          <div className="mt-6 max-w-[62ch] space-y-4 text-base leading-relaxed text-tinta-suave sm:text-lg">
            <p>
              Impulsamos el desarrollo de nuestra comunidad a través de la educación: cursos, capacitaciones y
              asesoramiento educativo para estudiantes y profesionales, con calidad y vocación de servicio.
            </p>
            <p>
              Nuestra formación es teórico-práctica y se desarrolla en modalidad presencial, semipresencial o virtual.
            </p>
          </div>

          <h3 className="mt-12 font-heading text-lg font-bold text-ink">Por qué formarte con Horus Group</h3>
          <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {BENEFICIOS.map((beneficio) => (
              <div key={beneficio.titulo} className="border-t border-ink/20 py-4">
                <dt className="flex items-baseline gap-3 font-semibold leading-snug text-ink">
                  <span aria-hidden="true" className="h-0.5 w-4 shrink-0 translate-y-[-0.3em] bg-gold" />
                  {beneficio.titulo}
                </dt>
                <dd className="mt-1.5 pl-7 text-[0.95rem] leading-relaxed text-tinta-suave">{beneficio.texto}</dd>
              </div>
            ))}
          </dl>

          <Link
            href="/quienes-somos"
            className="mt-9 inline-flex items-center gap-2 text-[0.95rem] font-semibold text-ink underline decoration-gold decoration-2 underline-offset-[7px] transition-colors hover:decoration-ink"
          >
            Conoce quiénes somos
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        <div className="lg:col-span-5 lg:pt-16">
          <h3 className="font-heading text-lg font-bold text-ink">Convenios con colegios e instituciones</h3>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-tinta-suave">
            Toca un logo para ver el nombre completo del colegio.
          </p>
          <LogosConvenios />
          <a
            href="#convenios"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ink underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-ink"
          >
            Ver el detalle de los convenios
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </section>
  );
}
