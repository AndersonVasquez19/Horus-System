'use client';

import Link from 'next/link';
import { CalendarPlus, Plus, UserPlus } from 'lucide-react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';

/** Accesos rápidos del tablero filtrados por los permisos efectivos de la sesión. */
export function AccesosRapidosTablero() {
  const puedeMatricular = usePuede('matriculas.crear');
  const puedeEstudiantes = usePuede('estudiantes.ver');
  const puedeConvocatorias = usePuede('convocatorias.ver');

  if (!puedeMatricular && !puedeEstudiantes && !puedeConvocatorias) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {puedeMatricular ? (
        <Link
          href="/admin/academico/matriculas/nueva"
          className="inline-flex items-center gap-1.5 rounded-lg bg-academico-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-academico-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nueva matrícula
        </Link>
      ) : null}
      {puedeEstudiantes ? (
        <Link
          href="/admin/academico/estudiantes"
          className="inline-flex items-center gap-1.5 rounded-lg border border-panel-border bg-panel-surface px-3 py-2 text-xs font-semibold text-panel-text transition hover:bg-panel-bg"
        >
          <UserPlus className="h-3.5 w-3.5 text-academico-700" aria-hidden="true" />
          Estudiantes
        </Link>
      ) : null}
      {puedeConvocatorias ? (
        <Link
          href="/admin/academico/convocatorias"
          className="inline-flex items-center gap-1.5 rounded-lg border border-panel-border bg-panel-surface px-3 py-2 text-xs font-semibold text-panel-text transition hover:bg-panel-bg"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-academico-700" aria-hidden="true" />
          Convocatorias
        </Link>
      ) : null}
    </div>
  );
}
