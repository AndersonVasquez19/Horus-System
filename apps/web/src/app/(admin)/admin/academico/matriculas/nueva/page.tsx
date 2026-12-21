import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Nueva matrícula · Gestión académica' };

type Parametros = Record<string, string | string[] | undefined>;

/**
 * Mantiene compatibilidad con todos los enlaces externos hacia `/matriculas/nueva`
 * (`Estudiantes`, `Cursos`, `Inicio` y paleta de comandos `Ctrl+K`), redirigiendo al listado
 * con el modal centrado de nueva matrícula abierto y preseleccionado.
 */
export default function NuevaMatriculaPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  return (
    <Suspense fallback={null}>
      <RedirigirAlModal searchParams={searchParams} />
    </Suspense>
  );
}

async function RedirigirAlModal({ searchParams }: { searchParams: Promise<Parametros> }): Promise<never> {
  const { estudiante_id: idEstudiante, curso_id: idCurso, convocatoria } = await searchParams;
  const destino: Record<string, string> = { nueva: '1' };

  if (typeof idEstudiante === 'string' && /^\d{1,10}$/.test(idEstudiante)) {
    destino.estudiante_id = idEstudiante;
  }
  if (typeof idCurso === 'string' && /^\d{1,10}$/.test(idCurso)) {
    // Se usa `pre_curso_id` para preseleccionar en el modal sin filtrar la tabla detrás.
    destino.pre_curso_id = idCurso;
  }

  if (typeof convocatoria === 'string' && /^[0-9a-f-]{36}$/i.test(convocatoria)) {
    destino.pre_convocatoria = convocatoria.toLowerCase();
  }

  redirect(rutas.matriculas.listado(destino));
}
