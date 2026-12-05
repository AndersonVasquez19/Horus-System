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
    default: 'Horus Group SRL | Soluciones en tecnología y capacitación en Cajamarca',
    template: '%s | Horus Group SRL',
  },
  description:
    'Horus Group SRL: especialistas en cableado estructurado, cámaras de seguridad, soporte técnico, capacitaciones y asesoramiento profesional en Cajamarca, Perú.',
  keywords: [
    'Horus Group',
    'Cajamarca',
    'cámaras de seguridad',
    'cableado estructurado',
    'soporte técnico',
    'cursos de tecnología',
    'capacitaciones profesionales',
    'convenios institucionales',
    'diplomados',
  ],
  authors: [{ name: 'Horus Group SRL' }],
  creator: 'Horus Group SRL',
  openGraph: {
    type: 'website',
    locale: 'es_PE',
    url: 'https://horusgroupsrl.com',
    siteName: 'Horus Group SRL',
    title: 'Horus Group SRL | Tecnología, Capacitaciones y Soporte en Cajamarca',
    description:
      'Soluciones tecnológicas, capacitaciones y soporte para hogares, empresas y profesionales en Cajamarca, Perú.',
    images: [
      {
        url: '/images/index/hero/hero-tecnologia.jpg',
        width: 1200,
        height: 630,
        alt: 'Horus Group SRL',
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
