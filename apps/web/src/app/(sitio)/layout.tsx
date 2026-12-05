import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DocumentoSitio } from '@/components/layout/documento-sitio';

/*
 * Layout raíz de la web pública. Desde el 04/12/2026 el panel (/admin) y el acceso son raíces aparte, con su propio
 * <html>/<body> y su propia hoja de estilos: la web pública ya no necesita ocultar nada ni aislar su tema.
 */
export const metadata: Metadata = {
  metadataBase: new URL('https://horusgroupsrl.com'),
  title: {
    default: 'Horus Group SRL | Cursos, capacitaciones y formación profesional en Cajamarca',
    template: '%s | Horus Group SRL',
  },
  description:
    'Horus Group SRL: cursos, capacitaciones y asesoramiento educativo en Cajamarca, con convenios con colegios profesionales y certificación física y digital.',
  keywords: [
    'Horus Group',
    'Cajamarca',
    'cursos',
    'capacitaciones profesionales',
    'formación profesional',
    'asesoramiento educativo',
    'certificación',
    'convenios con colegios profesionales',
    'diplomados',
  ],
  authors: [{ name: 'Horus Group SRL' }],
  creator: 'Horus Group SRL',
  openGraph: {
    type: 'website',
    locale: 'es_PE',
    url: 'https://horusgroupsrl.com',
    siteName: 'Horus Group SRL',
    title: 'Horus Group SRL | Cursos y capacitaciones en Cajamarca',
    description:
      'Cursos, capacitaciones y asesoramiento educativo para estudiantes y profesionales en Cajamarca, Perú.',
    images: [
      {
        url: '/images/index/hero/hero-capacitaciones.jpg',
        width: 1920,
        height: 865,
        alt: 'Participantes de una capacitación de Horus Group en Cajamarca',
      },
    ],
  },
  icons: {
    icon: '/images/index/logos/logo-horus.png',
    apple: '/images/index/logos/logo-horus.png',
  },
};

export default function SitioLayout({ children }: { children: ReactNode }) {
  return <DocumentoSitio>{children}</DocumentoSitio>;
}
