'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { Button } from '@/components/ui/button';
import { rutas } from '@/lib/panel/rutas';

/** Acción principal del tablero, solo para quien puede matricular. */
export function AccionPrincipalTablero() {
  if (!usePuede('matriculas.crear')) return null;
  return (
    <Button asChild>
      <Link href={rutas.matriculas.nueva()}>
        <Plus aria-hidden="true" />
        Nueva matrícula
      </Link>
    </Button>
  );
}
