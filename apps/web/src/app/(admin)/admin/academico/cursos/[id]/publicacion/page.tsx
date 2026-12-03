import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PanelPublicacion } from '@/components/academico/panel-publicacion';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import type { CursoDetalle, PublicacionCurso } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { rutaFichaCurso } from '@/lib/panel/ficha-curso';
import { etiqueta } from '@/lib/panel/formato';

export const metadata = { title: 'Publicación web · Cursos · Gestión académica' };

/* La Navbar pública del layout raíz usa `usePathname` fuera de `<Suspense>`: permite render en servidor. */
export const instant = false;

type Parametros = Record<string, string | string[] | undefined>;

export default function PublicacionCursoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Parametros>;
}) {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-panel-bg" aria-busy="true" aria-label="Cargando publicación web" />}>
      <ContenidoPublicacionCurso params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ContenidoPublicacionCurso({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Parametros>;
}) {
  const { id } = await params;
  const { preparar } = await searchParams;
  const idLimpio = id.slice(0, 20);

  if (!/^\d{1,10}$/.test(idLimpio)) {
    return <EstadoSinResultados titulo="El curso no existe" />;
  }

  const rutaActual = `/admin/academico/cursos/${idLimpio}/publicacion${preparar === '1' ? '?preparar=1' : ''}`;
  const [resCurso, resPublicacion] = await Promise.all([
    consultarPanel<{ data: CursoDetalle }>(`academico/cursos/${idLimpio}`, rutaActual),
    consultarPanel<{ data: PublicacionCurso }>(`academico/cursos/${idLimpio}/publicacion`, rutaActual),
  ]);

  if (resCurso.estado === 'prohibido' || resPublicacion.estado === 'prohibido') {
    return <EstadoProhibido volver="/admin/academico/cursos" />;
  }
  if (resCurso.estado === 'no_encontrado') {
    return <EstadoSinResultados titulo="El curso no existe" />;
  }
  if (resCurso.estado !== 'ok') {
    return <EstadoError texto="No se pudo cargar la información del curso." />;
  }

  const curso = resCurso.datos.data;
  const publicacionInicial = resPublicacion.estado === 'ok' ? resPublicacion.datos.data : undefined;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={`Publicación web · ${curso.nombre}`}
        descripcion="Gestiona la ficha pública que se muestra en el sitio web y en el catálogo."
        migas={[
          { etiqueta: 'Inicio', href: '/admin/academico' },
          { etiqueta: 'Cursos', href: '/admin/academico/cursos' },
          { etiqueta: curso.codigo, href: rutaFichaCurso(curso.id) },
          { etiqueta: 'Publicación web' },
        ]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Insignia color={colorEstado(curso.estado)}>{etiqueta('estadoCurso', curso.estado)}</Insignia>
            <Insignia color={curso.publicado ? 'verde' : 'gris'}>{curso.publicado ? 'Publicado' : 'Privado'}</Insignia>
            {curso.eliminado ? <Insignia color="rojo">Archivado</Insignia> : null}
            <Link
              href="/admin/academico/cursos"
              className="inline-flex items-center gap-1.5 rounded-lg border border-panel-border bg-panel-surface px-3 py-2 text-sm font-medium text-panel-text transition hover:bg-panel-bg"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver a Cursos
            </Link>
          </div>
        }
      />

      <PanelPublicacion
        curso={curso}
        publicacionInicial={publicacionInicial}
        prepararAlCargar={preparar === '1'}
      />
    </div>
  );
}
