import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DocumentoPanel, METADATOS_INTERNOS } from '@/components/panel/documento-panel';
import { BarraAcceso, FondoAcceso, PieAcceso, TarjetaAcceso } from '@/features/acceso/marco';

/*
 * Acceso al panel (login, registro y recuperación de contraseña), fuera de /admin. Es una raíz propia que comparte
 * documento y estilos con el panel (`DocumentoPanel`): no carga la barra, el pie ni el chat de la web pública.
 * Rediseño visual del 05/12/2026: foto en duotono de la marca y tarjeta centrada (`features/acceso/marco`).
 */
export const metadata: Metadata = {
  ...METADATOS_INTERNOS,
  title: { default: 'Acceso al panel', template: '%s | Panel Horus' },
  description: 'Acceso al panel administrativo interno de Horus Group SRL.',
  openGraph: { type: 'website', siteName: 'Horus Group SRL', locale: 'es_PE', title: 'Acceso al panel' },
};

export default function AccesoLayout({ children }: { children: ReactNode }) {
  return (
    <DocumentoPanel className="isolate bg-[#061525] text-foreground antialiased">
      <FondoAcceso />
      <div className="flex min-h-svh flex-col">
        <BarraAcceso />
        <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 sm:py-10">
          <TarjetaAcceso>{children}</TarjetaAcceso>
        </main>
        <PieAcceso />
      </div>
    </DocumentoPanel>
  );
}
