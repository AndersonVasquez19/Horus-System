import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HERO_STATS } from '@/data/hero-slides';
import { cn } from '@/lib/utils';
import { dmSans, sora } from './fuentes-portada';
import { FranjaManta } from './tejido';

const TITULO = '[font-family:var(--fuente-portada-titulo)]';
const TEXTO = '[font-family:var(--fuente-portada-texto)]';

/**
 * Portada de inicio (rediseño final del hero, 05/12/2026). El fondo es el protagonista: la ilustración de curvas azules
 * con filos dorados que eligió el propietario (sin fotografías). El contenido es solo el titular, el subtítulo y dos
 * acciones. La franja de cifras de debajo no cambia.
 */
export function Portada() {
  return (
    <section
      aria-labelledby="portada-titulo"
      className={cn('relative bg-ink-dark pt-[75px] text-white', sora.variable, dmSans.variable)}
    >
      <div className={cn('relative isolate overflow-hidden', TEXTO)}>
        <FondoCurvas />

        <div className="relative mx-auto flex min-h-[34rem] max-w-7xl items-center px-4 py-20 sm:min-h-[38rem] sm:px-6 lg:min-h-[min(calc(100svh-75px-8rem),46rem)] lg:px-8 lg:py-28">
          <div className="max-w-[54rem]">
            <h1
              id="portada-titulo"
              className={cn(
                TITULO,
                'text-[clamp(2.2rem,1.1rem+4.4vw,4.1rem)] font-bold leading-[1.06] tracking-[-0.035em] text-balance',
              )}
            >
              Cursos y capacitaciones para impulsar tu <span className="text-gold">futuro profesional</span>
            </h1>

            <p className="mt-7 max-w-[46ch] text-base leading-relaxed text-sobre-tinta sm:text-lg">
              Horus Group SRL ofrece formación profesional, capacitaciones y asesoramiento educativo en Cajamarca y La
              Libertad.
            </p>

            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/educacion/cursos"
                className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-gold px-6 py-3.5 text-[0.95rem] font-semibold text-ink-dark transition-colors duration-200 hover:bg-gold-light"
              >
                Explorar cursos
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </Link>
              <Link
                href="/contactos"
                className="inline-flex items-center justify-center rounded-md border border-white/25 px-6 py-3.5 text-[0.95rem] font-semibold text-white transition-colors duration-200 hover:border-gold hover:bg-white/5"
              >
                Contáctanos
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-ink-dark text-white">
        <FranjaManta />
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-9 sm:px-6 lg:grid-cols-4 lg:px-8">
          {HERO_STATS.map((stat, i) => (
            <div key={stat.label} className="flex flex-col">
              <dt className="order-2 mt-1 text-sm leading-snug text-sobre-tinta">{stat.label}</dt>
              <dd className="order-1 font-heading text-3xl font-extrabold tracking-[-0.02em] tabular-nums sm:text-4xl">
                <span
                  aria-hidden="true"
                  className="hilo-tenso mb-4 block h-0.5 w-10 bg-gold"
                  style={{ animationDelay: `${300 + i * 120}ms` }}
                />
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/**
 * Fondo de curvas: la ilustración ocupa todo el hero y conserva sus filos dorados. Un velo del mismo azul de su borde
 * oscurece solo la franja del texto, para que las curvas no compitan con el titular. En escritorio la ilustración se
 * desplaza a la derecha para que el arco dorado pase junto al titular y no por encima; en móvil se encuadra su zona oscura.
 * Aquí no va la marca de agua: sobre las curvas se mezclaba con los filos dorados.
 */
function FondoCurvas() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[#091933]">
      <div className="absolute inset-0 lg:-right-[10%] lg:left-[10%]">
        <Image
          src="/images/index/hero/fondo-portada-curvas.jpg"
          alt=""
          fill
          priority
          sizes="110vw"
          className="object-cover object-[18%_center] lg:object-center"
        />
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(9,25,51,0.82)_0%,rgba(9,25,51,0.55)_38%,rgba(9,25,51,0)_62%)]" />
    </div>
  );
}
