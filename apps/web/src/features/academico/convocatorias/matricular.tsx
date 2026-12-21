'use client';

import { UserPlus } from 'lucide-react';
import Link from 'next/link';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { Button } from '@/components/ui/button';
import type { ConvocatoriaResumen } from '@/features/academico/tipos';
import { rutas } from '@/lib/panel/rutas';

/** Una convocatoria admite matrículas nuevas solo abierta o en curso y con cupo libre (Laravel vuelve a comprobarlo). */
export function admiteMatricular(c: Pick<ConvocatoriaResumen, 'estado' | 'cupos' | 'curso'>): boolean {
  return (c.estado === 'abierta' || c.estado === 'en_curso') && c.cupos.disponibles > 0 && c.curso !== null;
}

/** Enlace al modal de nueva matrícula con el curso y la convocatoria ya elegidos. */
export function hrefMatricular(c: Pick<ConvocatoriaResumen, 'identificador' | 'curso'>): string {
  return rutas.matriculas.nueva({ curso_id: c.curso?.id, convocatoria: c.identificador });
}

/** Botón «Matricular» de la cabecera de la ficha de convocatoria (permiso `matriculas.crear`). */
export function BotonMatricularConvocatoria({ convocatoria }: { convocatoria: ConvocatoriaResumen }) {
  const puede = usePuede('matriculas.crear');
  if (!puede || !admiteMatricular(convocatoria)) return null;
  return (
    <Button asChild variant="outline">
      <Link href={hrefMatricular(convocatoria)}>
        <UserPlus aria-hidden="true" /> Matricular
      </Link>
    </Button>
  );
}
