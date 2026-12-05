import type { ReactNode } from 'react';
import { ShellPanel } from '@/components/panel/shell/shell-panel';
import { NAVEGACION } from '@/lib/panel/navegacion';

/** Panel académico: estructura común (barra lateral, barra superior y contenido) con el menú único de `lib/panel/navegacion`. */
export default function AcademicoLayout({ children }: { children: ReactNode }) {
  return (
    <ShellPanel titulo="Gestión académica" navegacion={NAVEGACION}>
      {children}
    </ShellPanel>
  );
}
