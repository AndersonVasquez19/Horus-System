import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DocumentoVerificacion } from '@/components/layout/documento-verificacion';

/*
 * Verificación pública de certificados (`/verificar/{código}`, la dirección del QR del PDF y del correo). Es una raíz propia:
 * no carga la barra, el pie ni el chat de la web pública, y nunca se indexa. Rediseño del 20/12/2026.
 */
export const metadata: Metadata = {
  metadataBase: new URL('https://horusgroupsrl.com'),
  title: 'Verificación de certificados | Horus Group',
  description: 'Comprueba que un certificado de Horus Group es auténtico.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  icons: { icon: '/images/index/logos/logo-horus.png', apple: '/images/index/logos/logo-horus.png' },
};

export default function VerificacionLayout({ children }: { children: ReactNode }) {
  return <DocumentoVerificacion>{children}</DocumentoVerificacion>;
}
