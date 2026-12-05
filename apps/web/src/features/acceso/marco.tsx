'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, KeyRound, LockKeyhole, MailCheck, ShieldCheck, UserCheck, type LucideIcon } from 'lucide-react';
import { useSelectedLayoutSegment } from 'next/navigation';
import { LogoHorus } from '@/components/panel/logo-horus';

/**
 * Marco visual del acceso (rediseño del 05/12/2026): una foto de trabajo en computadora, en duotono de la marca, ocupa
 * toda la pantalla y encima va una sola tarjeta centrada con el formulario. Solo es presentación: los formularios, su
 * validación y el BFF de autenticación no cambian. La tarjeta es blanca (elegida sobre la variante de cristal).
 */

const FOTO = '/images/acceso/fondo-acceso-teclado.jpg';

/** El dato de cada ruta que conviene tener a la vista; va al pie de la tarjeta. */
const NOTAS: Record<string, { texto: string; Icono: LucideIcon }> = {
  login: { texto: 'Acceso exclusivo para el personal autorizado.', Icono: ShieldCheck },
  registro: { texto: 'Las cuentas nuevas empiezan sin acceso hasta que un administrador las habilita.', Icono: UserCheck },
  'recuperar-contrasena': { texto: 'El enlace es de un solo uso y vence en 60 minutos.', Icono: MailCheck },
  'restablecer-contrasena': { texto: 'Al guardarla se cierran todas tus sesiones abiertas.', Icono: KeyRound },
};

/**
 * Fondo de pantalla completa: la foto nítida y, encima, un velo tinta más denso en los bordes y bajo la tarjeta, para
 * que el formulario destaque y las manos sobre el teclado se lean a los lados.
 */
export function FondoAcceso() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0a1929]">
      <Image src={FOTO} alt="" fill priority sizes="100vw" className="object-cover object-[60%_center]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(6,21,37,0.45)_0%,rgba(6,21,37,0.62)_45%,rgba(6,21,37,0.9)_100%)]" />
    </div>
  );
}

/** Barra superior: marca y regreso al sitio público. Sin navegación: aquí solo se entra al panel. */
export function BarraAcceso() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 pt-6 sm:px-8">
      <div className="flex items-center gap-3">
        <LogoHorus className="h-9 w-auto shrink-0" prioridad />
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-white">Horus Group</p>
          <p className="text-xs text-[#c3cfdd]">Gestión académica</p>
        </div>
      </div>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-sm font-medium text-[#dbe4ee] transition-colors hover:text-white"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>
          Volver<span className="hidden sm:inline"> al sitio web</span>
        </span>
      </Link>
    </header>
  );
}

/** Tarjeta centrada con el formulario y, al pie, la nota de la ruta activa. */
export function TarjetaAcceso({ children }: { children: ReactNode }) {
  const segmento = useSelectedLayoutSegment();
  const nota = (segmento ? NOTAS[segmento] : undefined) ?? NOTAS.login!;

  return (
    <div className="w-full max-w-[440px] rounded-2xl border border-white/10 bg-card p-6 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)] sm:p-9">
      <span aria-hidden="true" className="mb-6 block h-0.5 w-10 rounded-full bg-brand" />
      {children}
      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <nota.Icono className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
        {nota.texto}
      </p>
    </div>
  );
}

/** Pie con el aviso de uso interno. */
export function PieAcceso() {
  return (
    <p className="flex items-center justify-center gap-1.5 px-5 pb-6 text-xs text-[#b4c2d3]">
      <LockKeyhole className="size-3.5" aria-hidden="true" />
      Uso interno · Horus Group SRL · Cajamarca, Perú
    </p>
  );
}

/** H1 y entradilla de cada página de acceso. */
export function EncabezadoAcceso({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-[1.75rem]">{titulo}</h1>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{descripcion}</p>
    </div>
  );
}
