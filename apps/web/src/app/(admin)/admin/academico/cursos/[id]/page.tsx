import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { rutaFichaCurso } from '@/lib/panel/ficha-curso';

export const metadata = { title: 'Curso · Gestión académica' };

/*
 * Ruta con parámetro dinámico: la Navbar pública del layout raíz (protegido; oculta en el panel) usa
 * `usePathname` fuera de `<Suspense>` y bloquea el prerender de rutas dinámicas, así que se permite que la navegación
 * espere al servidor. Retirar cuando la web pública pase a su route group.
 */
export const instant = false;

type Parametros = Record<string, string | string[] | undefined>;

/**
 * La ficha del curso es un modal sobre el listado. Esta dirección se mantiene para los enlaces que apuntan a un curso
 * (buscador, `Ctrl+K`, Ediciones, Matrículas, Historial de actividad y marcadores): redirige abriendo su ficha.
 */
export default function CursoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametros> }) {
  return (
    <Suspense fallback={null}>
      <RedirigirAlModal params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function RedirigirAlModal({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametros> }): Promise<never> {
  const { id } = await params;
  const { pestana, preparar } = await searchParams;
  const idLimpio = id.slice(0, 20);

  if (pestana === 'publicacion' && /^\d{1,10}$/.test(idLimpio)) {
    redirect(`/admin/academico/cursos/${idLimpio}/publicacion${preparar === '1' ? '?preparar=1' : ''}`);
  }

  redirect(rutaFichaCurso(idLimpio));
}
