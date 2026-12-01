import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { rutaFichaEstudiante } from '@/lib/panel/ficha-estudiante';

export const metadata = { title: 'Ficha del estudiante · Gestión académica' };

// Ver la nota de cursos/[id]: la Navbar pública del layout raíz bloquea el prerender de rutas dinámicas.
export const instant = false;

/**
 * La ficha del estudiante es un modal sobre el listado. Esta dirección se conserva para los enlaces del resto del panel
 * (buscador, `Ctrl+K`, Matrículas, Ediciones, Certificados, Cursos e historial de actividad) y redirige al modal.
 */
export default function EstudiantePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <RedirigirAlModal params={params} />
    </Suspense>
  );
}

async function RedirigirAlModal({ params }: { params: Promise<{ id: string }> }): Promise<never> {
  const { id } = await params;
  redirect(rutaFichaEstudiante(id.slice(0, 20)));
}
