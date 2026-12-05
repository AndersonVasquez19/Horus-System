import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { METADATOS_INTERNOS } from '@/components/panel/documento-panel';

/*
 * Layout común de /admin: metadatos del panel. El documento (<html>/<body>, tipografía y estilos) lo pone la raíz
 * `app/(admin)/layout.tsx`, separada de la web pública. Las rutas se protegen con sesión y permisos en Laravel
 * (PanelShell + GuardiaPanel).
 */
export const metadata: Metadata = {
  ...METADATOS_INTERNOS,
  title: {
    default: 'Panel administrativo',
    template: '%s | Panel Horus',
  },
  description: 'Panel administrativo interno de Horus Group SRL.',
  openGraph: {
    type: 'website',
    siteName: 'Horus Group SRL',
    locale: 'es_PE',
    title: 'Panel administrativo',
  },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
