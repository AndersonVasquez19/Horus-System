import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DocumentoPanel, METADATOS_INTERNOS } from '@/components/panel/documento-panel';
import { CabeceraMovil, ColumnaMarca } from '@/features/acceso/marco';

/*
 * Acceso al panel (login, registro y recuperación de contraseña), fuera de /admin. Es una raíz propia que comparte
 * documento y estilos con el panel (`DocumentoPanel`): no carga la barra, el pie ni el chat de la web pública.
 */
export const metadata: Metadata = {
  ...METADATOS_INTERNOS,
  title: { default: 'Acceso al panel', template: '%s | Panel Horus' },
  description: 'Acceso al panel administrativo interno de Horus Group SRL.',
  openGraph: { type: 'website', siteName: 'Horus Group SRL', locale: 'es_PE', title: 'Acceso al panel' },
};

export default function AccesoLayout({ children }: { children: ReactNode }) {
  return (
    <DocumentoPanel className="bg-background text-foreground antialiased lg:grid lg:grid-cols-[minmax(360px,40%)_1fr]">
      <ColumnaMarca />
      <div className="flex min-h-svh flex-col lg:min-h-0">
        <CabeceraMovil />
        <main className="flex flex-1 items-center justify-center px-5 py-8 sm:px-10 sm:py-12">
          <div className="w-full max-w-[420px] rounded-card border border-border bg-card p-6 shadow-card sm:p-8">{children}</div>
        </main>
      </div>
    </DocumentoPanel>
  );
}
