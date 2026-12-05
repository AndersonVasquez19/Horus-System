'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Dialog } from 'radix-ui';
import { useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { CONVENIOS, type Convenio } from '@/data/convenios';
import { EncabezadoSeccion, FranjaManta } from './tejido';

const INTERVALO_MS = 6000;

/**
 * Convenios reales (`data/convenios.ts`). El carrusel es una pista con desplazamiento por pasos (se arrastra en el
 * celular) y conserva sus controles: anterior, siguiente y pausa; la rotación automática se detiene al pasar el
 * puntero, al enfocar, con el detalle abierto o con movimiento reducido. El detalle usa el diálogo de Radix: atrapa
 * el foco, cierra con Escape y lo devuelve al botón que lo abrió.
 */
export function ConveniosSection({
  title = 'Convenios con colegios profesionales',
  intro = 'Alianzas con colegios profesionales e instituciones que respaldan nuestras certificaciones.',
}: {
  title?: string;
  intro?: string;
}) {
  const total = CONVENIOS.length;
  const pistaRef = useRef<HTMLUListElement>(null);
  const [indice, setIndice] = useState(0);
  const [visibles, setVisibles] = useState(1);
  const [pausadoPorUsuario, setPausadoPorUsuario] = useState(false);
  const [enInteraccion, setEnInteraccion] = useState(false);
  const [activo, setActivo] = useState<Convenio | null>(null);
  // Botón que abrió el detalle: el foco vuelve a él al cerrar (con varios disparadores Radix no sabría a cuál).
  const disparadorRef = useRef<HTMLButtonElement | null>(null);
  const movimientoReducido = useReducedMotion();
  const enMovimiento = !pausadoPorUsuario && !enInteraccion && activo === null && !movimientoReducido;

  const paso = useCallback(() => {
    const pista = pistaRef.current;
    const primera = pista?.firstElementChild as HTMLElement | null;
    if (!pista || !primera) return 0;
    const separacion = parseFloat(getComputedStyle(pista).columnGap || '0') || 0;
    return primera.offsetWidth + separacion;
  }, []);

  const irA = useCallback(
    (i: number) => {
      const pista = pistaRef.current;
      if (!pista) return;
      pista.scrollTo({ left: i * paso(), behavior: movimientoReducido ? 'auto' : 'smooth' });
    },
    [paso, movimientoReducido],
  );

  const ultimo = Math.max(0, total - visibles);
  const siguiente = useCallback(() => irA(indice >= ultimo ? 0 : indice + 1), [irA, indice, ultimo]);
  const anterior = useCallback(() => irA(indice <= 0 ? ultimo : indice - 1), [irA, indice, ultimo]);

  // `contain: paint` en la pista: sin él, Chrome sumaba el ancho de la pista al documento y la página se desplazaba
  // en horizontal.
  // El índice y las tarjetas visibles salen de la propia pista (sirve para el arrastre táctil y el redimensionado).
  useEffect(() => {
    const pista = pistaRef.current;
    if (!pista) return;
    const medir = () => {
      const p = paso();
      if (p <= 0) return;
      setIndice(Math.round(pista.scrollLeft / p));
      setVisibles(Math.max(1, Math.round(pista.clientWidth / p)));
    };
    medir();
    pista.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      pista.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, [paso]);

  useEffect(() => {
    if (!enMovimiento || ultimo === 0) return;
    const temporizador = setInterval(siguiente, INTERVALO_MS);
    return () => clearInterval(temporizador);
  }, [enMovimiento, siguiente, ultimo]);

  const primero = Math.min(indice + 1, total);
  const final = Math.min(total, indice + visibles);
  const rango = primero === final ? `${primero} de ${total}` : `${primero}–${final} de ${total}`;

  return (
    <section id="convenios" aria-labelledby="convenios-titulo" className="scroll-mt-20 bg-ink-dark text-white">
      <FranjaManta conTrama />
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <EncabezadoSeccion
          id="convenios-titulo"
          titulo={title}
          oscuro
          accion={
            <div className="flex items-center gap-2">
              <span aria-live="polite" className="mr-2 min-w-[6ch] text-sm font-medium tabular-nums text-sobre-tinta">
                {rango}
              </span>
              <BotonPista etiqueta="Convenios anteriores" onClick={anterior}>
                <ChevronLeft className="h-5 w-5" />
              </BotonPista>
              <BotonPista etiqueta="Convenios siguientes" onClick={siguiente}>
                <ChevronRight className="h-5 w-5" />
              </BotonPista>
              <BotonPista
                etiqueta={pausadoPorUsuario ? 'Reanudar la rotación automática' : 'Pausar la rotación automática'}
                onClick={() => setPausadoPorUsuario((p) => !p)}
                presionado={pausadoPorUsuario}
              >
                {pausadoPorUsuario ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </BotonPista>
            </div>
          }
        >
          {intro && <p>{intro}</p>}
        </EncabezadoSeccion>

        <Dialog.Root open={activo !== null} onOpenChange={(abierto) => !abierto && setActivo(null)}>
          <ul
            ref={pistaRef}
            aria-label="Convenios"
            onMouseEnter={() => setEnInteraccion(true)}
            onMouseLeave={() => setEnInteraccion(false)}
            onFocusCapture={() => setEnInteraccion(true)}
            onBlurCapture={() => setEnInteraccion(false)}
            className="-mx-4 mt-12 flex snap-x [contain:paint] snap-mandatory gap-5 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:mt-16 lg:scroll-px-0 lg:gap-6 lg:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {CONVENIOS.map((convenio) => (
              <li
                key={convenio.id}
                className="w-[82%] shrink-0 snap-start sm:w-[calc(50%-10px)] lg:w-[calc((100%-48px)/3)]"
              >
                <TarjetaConvenio
                  convenio={convenio}
                  onAbrir={(boton) => {
                    disparadorRef.current = boton;
                    setActivo(convenio);
                  }}
                />
              </li>
            ))}
          </ul>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink-dark/80" />
            <Dialog.Content
              className="superficie-clara fixed left-1/2 top-1/2 z-[61] flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md bg-white text-ink shadow-[0_24px_64px_-12px_rgba(3,12,22,0.55)] focus:outline-none"
              aria-describedby="convenio-detalle-alcance"
              onCloseAutoFocus={(evento) => {
                evento.preventDefault();
                disparadorRef.current?.focus();
              }}
            >
              {activo && <DetalleConvenio convenio={activo} />}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </section>
  );
}

function TarjetaConvenio({
  convenio,
  onAbrir,
}: {
  convenio: Convenio;
  onAbrir: (boton: HTMLButtonElement) => void;
}) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-md border border-white/12 bg-ink">
      <div className="relative aspect-[16/10] bg-ink-light">
        {convenio.imagen ? (
          <Image
            src={convenio.imagen}
            alt=""
            fill
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 48vw, 82vw"
            className="object-cover"
            style={{ objectPosition: convenio.posicion || 'center' }}
          />
        ) : (
          <div aria-hidden="true" className="grid h-full place-items-center trama-rombos opacity-50" />
        )}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 listas-fina" />
      </div>

      <div className="flex flex-1 flex-col p-6">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-md bg-white p-1.5">
          <Image src={convenio.logo} alt="" width={48} height={48} className="h-full w-full object-contain" />
        </div>
        <h3 className="mt-5 font-heading text-lg font-bold leading-snug text-white text-balance">{convenio.nombre}</h3>
        {/* Sin sigla propia (el nombre ya la contiene) no se repite. */}
        {!convenio.nombre.includes(convenio.siglas) && (
          <p className="mt-1.5 text-sm font-medium text-gold">{convenio.siglas}</p>
        )}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(evento) => onAbrir(evento.currentTarget)}
          className="mt-auto inline-flex items-center gap-2 self-start pt-6 text-sm font-semibold text-white underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-white"
        >
          Ver convenio
          <span className="sr-only">: {convenio.nombre}</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 text-gold transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </article>
  );
}

function DetalleConvenio({ convenio }: { convenio: Convenio }) {
  return (
    <>
      <div className="relative shrink-0">
        {convenio.imagen ? (
          <div className="relative h-52 bg-ink sm:h-64">
            <Image
              src={convenio.imagen}
              alt={`Firma del convenio con ${convenio.nombre}`}
              fill
              sizes="(min-width: 672px) 672px, 100vw"
              className="object-cover"
              style={{ objectPosition: convenio.posicion || 'center' }}
            />
          </div>
        ) : (
          <div className="grid h-40 place-items-center bg-ink">
            <div className="grid h-20 w-20 place-items-center rounded-md bg-white p-3">
              <Image src={convenio.logo} alt="" width={64} height={64} className="h-full w-full object-contain" />
            </div>
          </div>
        )}
        <div aria-hidden="true" className="h-1.5 listas-fina bg-ink" />
        <Dialog.Close
          aria-label="Cerrar detalle del convenio"
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-md bg-white text-ink shadow-reposo transition-colors hover:bg-niebla"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </Dialog.Close>
      </div>

      <div className="space-y-5 overflow-y-auto p-6 sm:p-8">
        <div>
          <Dialog.Title className="font-heading text-xl font-bold leading-snug sm:text-2xl">{convenio.nombre}</Dialog.Title>
          <p className="mt-1.5 text-sm font-semibold text-gold-text">{convenio.siglas}</p>
        </div>

        <div className="rounded-md bg-niebla p-5">
          <h4 className="font-heading text-sm font-bold">Beneficios para participantes</h4>
          <ul className="mt-3 space-y-2 text-sm text-tinta-suave">
            <li className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
              <span>Certificados oficiales con firma y sello de Decanatura y representantes de Horus Group.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
              <span>Validez acreditada para postulaciones y convocatorias en entidades públicas y privadas a nivel nacional.</span>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-heading text-sm font-bold">Alcance del convenio</h4>
          <Dialog.Description id="convenio-detalle-alcance" className="mt-2 text-sm leading-relaxed text-tinta-suave">
            {convenio.descripcion}
          </Dialog.Description>
        </div>

        <div className="flex justify-end border-t border-hilo pt-5">
          <Dialog.Close className="rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink-light">
            Entendido
          </Dialog.Close>
        </div>
      </div>
    </>
  );
}

function BotonPista({
  etiqueta,
  onClick,
  presionado,
  children,
}: {
  etiqueta: string;
  onClick: () => void;
  presionado?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      aria-pressed={presionado}
      className="grid h-11 w-11 place-items-center rounded-md border border-white/25 text-white transition-colors duration-200 hover:border-gold hover:bg-gold hover:text-ink-dark"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
