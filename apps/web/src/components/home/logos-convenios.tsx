'use client';

import Image from 'next/image';
import { Popover } from 'radix-ui';
import { X } from 'lucide-react';
import { CONVENIOS } from '@/data/convenios';

/**
 * Logos de los convenios reales con un Popover de Radix (se abre con clic, toque, Enter o Espacio; cierra con Escape y
 * devuelve el foco). Se usa Popover y no HoverCard porque este último no funciona al tacto ni con teclado.
 */
export function LogosConvenios() {
  return (
    <ul aria-label="Convenios" className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-3">
      {CONVENIOS.map((convenio) => (
        <li key={convenio.id}>
          <Popover.Root>
            <Popover.Trigger
              aria-label={convenio.nombre}
              className="grid aspect-square w-full place-items-center rounded-md border border-hilo bg-white p-3 shadow-reposo transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-ink/40 data-[state=open]:border-ink"
            >
              <Image src={convenio.logo} alt="" width={96} height={96} className="h-full max-h-20 w-full object-contain" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="top"
                align="center"
                sideOffset={10}
                collisionPadding={16}
                className="superficie-clara z-50 w-[min(20rem,calc(100vw-2rem))] rounded-md border border-hilo bg-white p-5 pr-12 text-ink shadow-[0_16px_40px_-12px_rgba(10,37,64,0.35)] focus:outline-none"
              >
                <p className="font-heading font-bold leading-snug">{convenio.nombre}</p>
                {!convenio.nombre.includes(convenio.siglas) && (
                  <p className="mt-1 text-sm font-semibold text-gold-text">{convenio.siglas}</p>
                )}
                <Popover.Close asChild>
                  <a
                    href="#convenios"
                    className="mt-3 inline-flex text-sm font-semibold text-ink underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-ink"
                  >
                    Ver el convenio
                  </a>
                </Popover.Close>
                <Popover.Close
                  aria-label="Cerrar"
                  className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-md text-tinta-suave transition-colors hover:bg-niebla hover:text-ink"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </Popover.Close>
                <Popover.Arrow className="fill-white" width={14} height={7} />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </li>
      ))}
    </ul>
  );
}
