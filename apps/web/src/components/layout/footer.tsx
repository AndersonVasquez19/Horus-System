import Link from 'next/link';
import Image from 'next/image';
import { BookOpen, Mail, MapPin, Phone } from 'lucide-react';
import { CONTACT_INFO } from '@/data/contactos';

type Red = keyof typeof CONTACT_INFO.socials;

/** Íconos de marca dibujados en SVG (lucide no los incluye). */
const REDES: { clave: Red; etiqueta: string; d: string }[] = [
  { clave: 'facebook', etiqueta: 'Facebook', d: 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z' },
  { clave: 'whatsapp', etiqueta: 'WhatsApp', d: 'M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z' },
  { clave: 'instagram', etiqueta: 'Instagram', d: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z' },
  { clave: 'tiktok', etiqueta: 'TikTok', d: 'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.84 4.84 0 0 1-1-.11z' },
  { clave: 'youtube', etiqueta: 'YouTube', d: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' },
];

const NAVEGACION = [
  { href: '/', etiqueta: 'Inicio' },
  { href: '/quienes-somos', etiqueta: 'Quiénes somos' },
  { href: '/educacion/cursos', etiqueta: 'Cursos' },
  { href: '/educacion/capacitaciones', etiqueta: 'Capacitaciones' },
  { href: '/educacion/asesoramiento', etiqueta: 'Asesoramiento' },
  { href: '/galeria', etiqueta: 'Galería' },
  { href: '/contactos', etiqueta: 'Contactos' },
];

const LEGALES = [
  { href: '/legales/politicas-devolucion', etiqueta: 'Políticas de devolución' },
  { href: '/legales/politicas-privacidad', etiqueta: 'Políticas de privacidad' },
  { href: '/legales/politicas-cookies', etiqueta: 'Políticas de cookies' },
  { href: '/legales/preguntas-frecuentes', etiqueta: 'Preguntas frecuentes (FAQ)' },
];

const claseEnlace =
  'text-sobre-tinta underline decoration-transparent decoration-gold underline-offset-[5px] transition-colors hover:text-white hover:decoration-gold';

export function Footer() {
  return (
    <footer className="bg-ink-dark text-white">
      <div aria-hidden="true" className="h-4 w-full listas-manta" />
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-3 rounded-md" aria-label="Horus Group SRL, ir al inicio">
              <span className="relative h-12 w-14">
                <Image src="/images/index/logos/logo-horus.png" alt="" fill sizes="56px" className="object-contain" />
              </span>
              <span className="font-heading text-xl font-extrabold">Horus Group SRL</span>
            </Link>
            <p className="mt-5 max-w-[38ch] text-[0.95rem] leading-relaxed text-sobre-tinta">
              Empresa cajamarquina de formación profesional: cursos, capacitaciones y asesoramiento educativo para
              estudiantes y profesionales.
            </p>
            <p className="mt-4 text-sm tabular-nums text-sobre-tinta">RUC {CONTACT_INFO.ruc}</p>
          </div>

          <nav aria-label="Enlaces del sitio" className="lg:col-span-2">
            <h2 className="font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold">Navegación</h2>
            <ul className="mt-5 space-y-3 text-[0.95rem]">
              {NAVEGACION.map((e) => (
                <li key={e.href}>
                  <Link href={e.href} className={claseEnlace}>
                    {e.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Términos y condiciones" className="lg:col-span-3">
            <h2 className="font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold">Términos y condiciones</h2>
            <ul className="mt-5 space-y-3 text-[0.95rem]">
              {LEGALES.map((e) => (
                <li key={e.href}>
                  <Link href={e.href} className={claseEnlace}>
                    {e.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lg:col-span-3">
            <h2 className="font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold">Contactos</h2>
            <ul className="mt-5 space-y-3.5 text-[0.95rem]">
              <li className="flex items-start gap-3">
                <Phone aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-gold" />
                <a href={`tel:+${CONTACT_INFO.phoneClean}`} className={claseEnlace}>
                  {CONTACT_INFO.phone}
                </a>
              </li>
              <li className="flex items-start gap-3">
                <Mail aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-gold" />
                <a href={`mailto:${CONTACT_INFO.email}`} className={`${claseEnlace} break-all`}>
                  {CONTACT_INFO.email}
                </a>
              </li>
              <li className="flex items-start gap-3">
                <MapPin aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-gold" />
                <span className="leading-relaxed text-sobre-tinta">{CONTACT_INFO.address}</span>
              </li>
            </ul>

            <h2 className="mt-8 font-heading text-sm font-bold uppercase tracking-[0.14em] text-gold">Síguenos</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {REDES.map((red) => (
                <li key={red.clave}>
                  <a
                    href={CONTACT_INFO.socials[red.clave]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${red.etiqueta} de Horus Group (se abre en una pestaña nueva)`}
                    className="grid h-11 w-11 place-items-center rounded-md border border-white/15 text-white transition-colors hover:border-gold hover:bg-gold hover:text-ink-dark"
                  >
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path d={red.d} />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-sobre-tinta">© 2026 Horus Group SRL. Todos los derechos reservados.</p>
          <Link
            href="/legales/libro-reclamaciones"
            className="group inline-flex items-center gap-3 self-start rounded-md border border-gold/50 px-4 py-3 transition-colors hover:border-gold hover:bg-gold/10"
          >
            <BookOpen aria-hidden="true" className="h-5 w-5 text-gold" />
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-semibold text-white">Libro de Reclamaciones</span>
              <span className="text-xs text-sobre-tinta">Libro Virtual · LRV-HORUS-2026-001</span>
            </span>
          </Link>
        </div>
      </div>
    </footer>
  );
}
