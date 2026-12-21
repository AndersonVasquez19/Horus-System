import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Skeleton } from '@/components/ui/skeleton';
import { estadoWeb } from '@/features/academico/cursos/publicacion/comun';
import { PanelPublicacion } from '@/features/academico/cursos/publicacion/panel-publicacion';
import type { CursoDetalle, PublicacionCurso } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Publicación web · Cursos · Gestión académica' };

/* La Navbar pública del layout raíz usa `usePathname` fuera de `<Suspense>`: permite render en servidor. */
export const instant = false;

type Parametros = Record<string, string | string[] | undefined>;

export default function PublicacionCursoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametros> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando publicación web" />}>
      <ContenidoPublicacionCurso params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ContenidoPublicacionCurso({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametros> }) {
  const { id } = await params;
  const { preparar } = await searchParams;
  const idLimpio = id.slice(0, 20);
  if (!/^\d{1,10}$/.test(idLimpio)) return <EstadoSinResultados titulo="El curso no existe" texto="Puede que se haya escrito mal la dirección." />;

  const rutaActual = rutas.cursos.publicacion(idLimpio, { preparar: preparar === '1' });
  // Curso y ficha en paralelo, una sola vez: el panel del cliente ya no vuelve a pedir la ficha.
  const [resCurso, resPublicacion] = await Promise.all([
    consultarPanel<{ data: CursoDetalle }>(`academico/cursos/${idLimpio}`, rutaActual),
    consultarPanel<{ data: PublicacionCurso }>(`academico/cursos/${idLimpio}/publicacion`, rutaActual),
  ]);

  if (resCurso.estado === 'prohibido' || resPublicacion.estado === 'prohibido') return <EstadoProhibido volver={rutas.cursos.listado()} />;
  if (resCurso.estado === 'no_encontrado') return <EstadoSinResultados titulo="El curso no existe" texto="Puede que se haya eliminado o que la dirección esté mal." />;
  if (resCurso.estado !== 'ok') return <EstadoError texto="No se pudo cargar la información del curso." />;

  const curso = resCurso.datos.data;

  return (
    <>
      <CabeceraPagina
        titulo={`Publicación web · ${curso.nombre}`}
        descripcion="La ficha pública que se muestra en el sitio web y en el catálogo."
        migas={[
          { etiqueta: 'Inicio', href: rutas.inicio },
          { etiqueta: 'Cursos', href: rutas.cursos.listado() },
          { etiqueta: curso.codigo, href: rutas.cursos.ficha(curso.id) },
          { etiqueta: 'Publicación web' },
        ]}
        meta={
          <>
            <EtiquetaEstado dominio="curso" valor={curso.estado} />
            <EtiquetaEstado dominio="publicacionWeb" valor={estadoWeb(curso)} />
            {curso.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminado" /> : null}
          </>
        }
      />
      {resPublicacion.estado === 'ok' ? (
        <PanelPublicacion curso={curso} publicacion={resPublicacion.datos.data} prepararAlCargar={preparar === '1'} />
      ) : (
        <EstadoError texto="No se pudo cargar la ficha pública del curso." />
      )}
    </>
  );
}
