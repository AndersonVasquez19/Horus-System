import type { ReactNode } from 'react';
import { DocumentoPanel } from '@/components/panel/documento-panel';
import { ProveedorConsultas } from '@/components/panel/proveedor-consultas';
import { TooltipProvider } from '@/components/ui/tooltip';

/*
 * Raíz del panel (/admin): documento propio con Geist y los tokens de `styles/panel.css`, separado de la web pública.
 * Aquí viven los proveedores que solo usa el panel (caché de consultas y tooltips).
 */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <DocumentoPanel>
      <ProveedorConsultas>
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      </ProveedorConsultas>
    </DocumentoPanel>
  );
}
