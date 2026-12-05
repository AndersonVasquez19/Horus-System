import type { ReactNode } from 'react';
import { Geist, Geist_Mono } from 'next/font/google';
import '@/styles/panel-app.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

/**
 * Documento de las raíces del panel y del acceso: <html>/<body> con Geist y los tokens de `styles/panel.css`
 * (clase `panel-raiz`). No carga la tipografía, la barra, el pie ni el chat de la web pública.
 */
export function DocumentoPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <html lang="es" className={`${geist.variable} ${geistMono.variable}`}>
      <body className={`panel-raiz min-h-svh ${className}`.trim()}>{children}</body>
    </html>
  );
}

/** Metadatos comunes de las raíces internas: nunca se indexan. */
export const METADATOS_INTERNOS = {
  metadataBase: new URL('https://horusgroupsrl.com'),
  keywords: [] as string[],
  icons: { icon: '/images/index/logos/logo-horus.png', apple: '/images/index/logos/logo-horus.png' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};
