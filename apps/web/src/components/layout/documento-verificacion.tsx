import type { CSSProperties, ReactNode } from 'react';
import { Montserrat, Poppins } from 'next/font/google';
import '@/app/globals.css';

const poppins = Poppins({ weight: ['400', '500', '600'], subsets: ['latin'], variable: '--font-poppins', display: 'swap' });
const montserrat = Montserrat({ weight: ['600', '700', '800'], subsets: ['latin'], variable: '--font-montserrat', display: 'swap' });

/**
 * Los tokens de `globals.css` pintan el sitio en azul noche. Esta página es clara: se redefinen en el propio <body>
 * (una regla de `body` sin capa gana a cualquier utilidad de Tailwind, pero no a una variable propia).
 */
const TEMA_CLARO = { '--background': '#f4f6f9', '--foreground': '#0f1b2d', '--foco': '#1b4469' } as CSSProperties;

/**
 * Documento de la página pública de verificación de certificados: <html>/<body> con las fuentes de la marca, sin la barra,
 * el pie ni el chat del sitio. Es una raíz aparte (`app/(verificacion)`), como el panel y el acceso.
 */
export function DocumentoVerificacion({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${poppins.variable} ${montserrat.variable}`}>
      <body style={TEMA_CLARO} className="min-h-svh antialiased selection:bg-[#c9a24b]/40 selection:text-[#0f1b2d] print:bg-white">
        {children}
      </body>
    </html>
  );
}
