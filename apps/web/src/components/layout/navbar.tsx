'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Dialog, NavigationMenu, VisuallyHidden } from 'radix-ui';
import { ChevronDown, Menu, MessageCircle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CONTACT_INFO } from '@/data/contactos';
import { TECNOLOGIAS_VISIBLES } from '@/lib/funciones';

interface Enlace {
  href: string;
  etiqueta: string;
  descripcion?: string;
}

const EDUCACION: Enlace[] = [
  { href: '/educacion/cursos', etiqueta: 'Cursos', descripcion: 'Cursos publicados por modalidad' },
  { href: '/educacion/capacitaciones', etiqueta: 'Capacitaciones', descripcion: 'Programas para personas y equipos' },
  { href: '/educacion/asesoramiento', etiqueta: 'Asesoramiento', descripcion: 'Acompañamiento para tu tesis o proyecto' },
];

/** Solo se muestra si el área «Tecnologías» está visible (`@/lib/funciones`); hoy está oculta. */
const TECNOLOGIAS: Enlace[] = [
  { href: '/tecnologias/cableado-estructurado', etiqueta: 'Cableado Estructurado' },
  { href: '/tecnologias/camaras-seguridad', etiqueta: 'Cámaras de Seguridad' },
  { href: '/tecnologias/soporte-mantenimiento', etiqueta: 'Soporte y Mantenimiento' },
];

const ANTES: Enlace[] = [
  { href: '/', etiqueta: 'Inicio' },
  { href: '/quienes-somos', etiqueta: 'Quiénes somos' },
];

const DESPUES: Enlace[] = [
  { href: '/galeria', etiqueta: 'Galería' },
  { href: '/contactos', etiqueta: 'Contactos' },
];

const RECLAMACIONES = '/legales/libro-reclamaciones';

function estaActivo(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  const pathname = usePathname() ?? '/';
  const [conSombra, setConSombra] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    const alDesplazar = () => setConSombra(window.scrollY > 8);
    alDesplazar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => window.removeEventListener('scroll', alDesplazar);
  }, []);

  // Al cambiar de ruta se cierra el menú móvil (ajuste durante el render, patrón recomendado por React).
  const [rutaAnterior, setRutaAnterior] = useState(pathname);
  if (rutaAnterior !== pathname) {
    setRutaAnterior(pathname);
    setMenuAbierto(false);
  }

  const educacionActiva = pathname.startsWith('/educacion');
  const tecnologiasActiva = pathname.startsWith('/tecnologias');

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 bg-ink-dark text-white transition-shadow duration-200',
        conSombra && 'shadow-[0_8px_24px_-12px_rgba(3,12,22,0.6)]',
      )}
    >
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <Marca />

        <NavigationMenu.Root aria-label="Navegación principal" className="relative hidden lg:block" delayDuration={120}>
          <NavigationMenu.List className="flex items-center gap-1">
            {ANTES.map((e) => (
              <ItemSimple key={e.href} enlace={e} activo={estaActivo(pathname, e.href)} />
            ))}

            {TECNOLOGIAS_VISIBLES && (
              <ItemDesplegable etiqueta="Tecnologías" enlaces={TECNOLOGIAS} activo={tecnologiasActiva} pathname={pathname} />
            )}
            <ItemDesplegable etiqueta="Educación" enlaces={EDUCACION} activo={educacionActiva} pathname={pathname} />

            {DESPUES.map((e) => (
              <ItemSimple key={e.href} enlace={e} activo={estaActivo(pathname, e.href)} />
            ))}
          </NavigationMenu.List>
        </NavigationMenu.Root>

        <MenuMovil
          abierto={menuAbierto}
          onAbiertoCambia={setMenuAbierto}
          pathname={pathname}
          educacionActiva={educacionActiva}
        />
      </div>
      <div aria-hidden="true" className="h-[3px] listas-fina opacity-80" />
    </header>
  );
}

function Marca() {
  return (
    <Link href="/" className="group flex shrink-0 items-center gap-3 rounded-md" aria-label="Horus Group SRL, ir al inicio">
      <span className="relative h-10 w-12">
        <Image src="/images/index/logos/logo-horus.png" alt="" fill sizes="48px" className="object-contain" priority />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-heading text-lg font-extrabold tracking-[-0.01em] text-white">Horus Group</span>
        <span className="mt-1 text-[0.7rem] font-medium tracking-[0.08em] text-gold">Formación profesional</span>
      </span>
    </Link>
  );
}

const claseEnlace = (activo: boolean) =>
  cn(
    'relative inline-flex h-11 items-center rounded-md px-3.5 text-[0.92rem] font-medium transition-colors duration-200',
    activo ? 'text-white' : 'text-sobre-tinta hover:text-white',
    'after:absolute after:inset-x-3.5 after:bottom-1.5 after:h-0.5 after:origin-left after:bg-gold after:transition-transform after:duration-300',
    activo ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100',
  );

function ItemSimple({ enlace, activo }: { enlace: Enlace; activo: boolean }) {
  return (
    <NavigationMenu.Item>
      <NavigationMenu.Link asChild active={activo}>
        <Link href={enlace.href} aria-current={activo ? 'page' : undefined} className={claseEnlace(activo)}>
          {enlace.etiqueta}
        </Link>
      </NavigationMenu.Link>
    </NavigationMenu.Item>
  );
}

function ItemDesplegable({
  etiqueta,
  enlaces,
  activo,
  pathname,
}: {
  etiqueta: string;
  enlaces: Enlace[];
  activo: boolean;
  pathname: string;
}) {
  return (
    <NavigationMenu.Item className="relative">
      <NavigationMenu.Trigger className={cn(claseEnlace(activo), 'group gap-1.5 data-[state=open]:text-white')}>
        {etiqueta}
        <ChevronDown
          aria-hidden="true"
          className="h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </NavigationMenu.Trigger>
      <NavigationMenu.Content className="absolute left-0 top-full z-50 pt-2">
        <ul className="w-72 overflow-hidden rounded-md border border-white/10 bg-ink p-2 shadow-[0_18px_40px_-12px_rgba(3,12,22,0.7)]">
          {enlaces.map((e) => {
            const actual = estaActivo(pathname, e.href);
            return (
              <li key={e.href}>
                <NavigationMenu.Link asChild active={actual}>
                  <Link
                    href={e.href}
                    aria-current={actual ? 'page' : undefined}
                    className={cn(
                      'flex flex-col gap-0.5 rounded-sm px-3.5 py-3 transition-colors duration-150',
                      actual ? 'bg-white/10' : 'hover:bg-white/5',
                    )}
                  >
                    <span className={cn('text-[0.92rem] font-semibold', actual ? 'text-gold' : 'text-white')}>
                      {e.etiqueta}
                    </span>
                    {e.descripcion && <span className="text-[0.8rem] leading-snug text-sobre-tinta">{e.descripcion}</span>}
                  </Link>
                </NavigationMenu.Link>
              </li>
            );
          })}
        </ul>
      </NavigationMenu.Content>
    </NavigationMenu.Item>
  );
}

function MenuMovil({
  abierto,
  onAbiertoCambia,
  pathname,
  educacionActiva,
}: {
  abierto: boolean;
  onAbiertoCambia: (abierto: boolean) => void;
  pathname: string;
  educacionActiva: boolean;
}) {
  const cerrar = () => onAbiertoCambia(false);
  const enlaceMovil = (e: Enlace, sangrado = false) => {
    const activo = estaActivo(pathname, e.href);
    return (
      <li key={e.href}>
        <Link
          href={e.href}
          onClick={cerrar}
          aria-current={activo ? 'page' : undefined}
          className={cn(
            'flex min-h-12 items-center justify-between rounded-md px-4 transition-colors',
            sangrado ? 'text-[0.98rem]' : 'font-heading text-lg font-bold',
            activo ? 'bg-white/10 text-gold' : 'text-white hover:bg-white/5',
          )}
        >
          {e.etiqueta}
          {activo && <span aria-hidden="true" className="h-0.5 w-5 bg-gold" />}
        </Link>
      </li>
    );
  };

  return (
    <Dialog.Root open={abierto} onOpenChange={onAbiertoCambia}>
      <Dialog.Trigger
        aria-label="Abrir menú"
        className="grid h-11 w-11 place-items-center rounded-md border border-white/20 text-white transition-colors hover:border-gold lg:hidden"
      >
        <Menu aria-hidden="true" className="h-5 w-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-ink-dark/70 lg:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-[71] flex w-[min(22rem,88vw)] flex-col bg-ink-dark text-white shadow-[-16px_0_40px_-12px_rgba(3,12,22,0.6)] focus:outline-none lg:hidden"
        >
          <VisuallyHidden.Root asChild>
            <Dialog.Title>Menú de navegación</Dialog.Title>
          </VisuallyHidden.Root>
          <div className="flex h-[4.5rem] items-center justify-between border-b border-white/10 px-4">
            <span className="font-heading text-lg font-extrabold">Horus Group</span>
            <Dialog.Close
              aria-label="Cerrar menú"
              className="grid h-11 w-11 place-items-center rounded-md border border-white/20 transition-colors hover:border-gold"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <div aria-hidden="true" className="h-[3px] listas-fina opacity-80" />

          <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-5">
            <ul className="space-y-1">
              {ANTES.map((e) => enlaceMovil(e))}
            </ul>

            {TECNOLOGIAS_VISIBLES && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="px-4 text-xs font-semibold uppercase tracking-[0.12em] text-gold">Tecnologías</p>
                <ul className="mt-2 space-y-1">{TECNOLOGIAS.map((e) => enlaceMovil(e, true))}</ul>
              </div>
            )}

            <div className="mt-5 border-t border-white/10 pt-4">
              <p className={cn('px-4 text-xs font-semibold uppercase tracking-[0.12em]', educacionActiva ? 'text-gold' : 'text-sobre-tinta')}>
                Educación
              </p>
              <ul className="mt-2 space-y-1">{EDUCACION.map((e) => enlaceMovil(e, true))}</ul>
            </div>

            <ul className="mt-5 space-y-1 border-t border-white/10 pt-4">
              {DESPUES.map((e) => enlaceMovil(e))}
              {enlaceMovil({ href: RECLAMACIONES, etiqueta: 'Libro de Reclamaciones' }, true)}
            </ul>
          </nav>

          <div className="border-t border-white/10 p-4">
            <a
              href={CONTACT_INFO.socials.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-gold text-[0.95rem] font-semibold text-ink-dark transition-colors hover:bg-gold-light"
            >
              <MessageCircle aria-hidden="true" className="h-4 w-4" />
              Escribir por WhatsApp
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
