import type { ReactNode } from 'react';
import { Montserrat, Poppins } from 'next/font/google';
import '@/app/globals.css';
import { ChatWidget } from '@/components/chat/chat-widget';
import { Footer } from '@/components/layout/footer';
import { Navbar } from '@/components/layout/navbar';

const poppins = Poppins({
  weight: ['300', '400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-poppins',
  display: 'swap',
});

const montserrat = Montserrat({
  weight: ['500', '600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-montserrat',
  display: 'swap',
});

/**
 * Documento de la web pública: <html>/<body> con su tema, barra, pie y chat. Lo usan el layout raíz de `(sitio)` y
 * `global-not-found.tsx` (el 404 de direcciones inexistentes, que no pasa por ningún layout). El panel y el acceso
 * tienen su propio documento (`components/panel/documento-panel.tsx`): son raíces separadas y no comparten estilos.
 */
export function DocumentoSitio({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${poppins.variable} ${montserrat.variable} scroll-smooth`}>
      <body className="min-h-screen flex flex-col bg-[#0A2540] text-slate-100 antialiased selection:bg-gold selection:text-ink-dark">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        <ChatWidget />
      </body>
    </html>
  );
}
