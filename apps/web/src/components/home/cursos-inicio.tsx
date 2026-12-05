import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { obtenerCursos, urlPublicaImagen } from '@/lib/horus-api';
import { CONTACT_INFO } from '@/data/contactos';
import { CursosFiltrables } from './cursos-filtrables';
import { EncabezadoSeccion, SelloTejido } from './tejido';

const MAXIMO = 3;

/**
 * Cursos de la portada: las mismas fichas publicadas y vigentes que entrega Laravel a /educacion/cursos (nunca datos
 * de ejemplo); el filtro por modalidad vive en `CursosFiltrables`. Mientras llegan se muestra el armazón; si no hay
 * cursos o Laravel no responde, un estado vacío con contacto.
 */
export function CursosInicio() {
  return (
    <section aria-labelledby="cursos-titulo" className="superficie-clara bg-niebla">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <EncabezadoSeccion
          id="cursos-titulo"
          titulo="Cursos disponibles"
          sello={false}
          accion={
            <Link
              href="/educacion/cursos"
              className="inline-flex items-center gap-2 text-[0.95rem] font-semibold text-ink underline decoration-gold decoration-2 underline-offset-[7px] hover:decoration-ink"
            >
              Ver todos los cursos
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          }
        >
          <p>Fichas publicadas y vigentes, con su modalidad, fecha de inicio y duración.</p>
        </EncabezadoSeccion>

        <div className="mt-12 lg:mt-16">
          <Suspense fallback={<ArmazonCursos />}>
            <ListaCursos />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

async function ListaCursos() {
  const resultado = await obtenerCursos();
  const cursos =
    resultado.ok && resultado.data.habilitado
      ? resultado.data.cursos.map((curso) => ({ ...curso, imagen_url: urlPublicaImagen(curso.imagen_url ?? null) }))
      : [];

  if (cursos.length === 0) return <SinCursos />;

  return <CursosFiltrables cursos={cursos} />;
}

function SinCursos() {
  return (
    <div className="grid gap-8 rounded-md border border-hilo bg-white p-8 sm:p-10 md:grid-cols-[auto_1fr] md:items-center">
      <SelloTejido tono="tinta" className="h-10 w-10" />
      <div>
        <h3 className="font-heading text-2xl font-bold text-ink">Pronto publicaremos nuevas ediciones</h3>
        <p className="mt-2 max-w-[60ch] leading-relaxed text-tinta-suave">
          En este momento no hay cursos publicados en la web. Escríbenos y te contamos qué cursos y capacitaciones se
          abrirán próximamente.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href={CONTACT_INFO.socials.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-3 text-sm font-semibold text-white hover:bg-ink-light"
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4" />
            Consultar por WhatsApp
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
          <Link
            href="/contactos"
            className="inline-flex items-center justify-center rounded-md border border-ink/25 px-5 py-3 text-sm font-semibold text-ink hover:border-ink"
          >
            Ir a Contactos
          </Link>
        </div>
      </div>
    </div>
  );
}

function ArmazonCursos() {
  return (
    <div role="status" aria-label="Cargando cursos" className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: MAXIMO }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-md border border-hilo bg-white">
          <div className="aspect-[16/10] animate-pulse bg-hilo/60" />
          <div className="space-y-3 p-6">
            <div className="h-5 w-3/4 animate-pulse rounded-sm bg-hilo/70" />
            <div className="h-4 w-full animate-pulse rounded-sm bg-hilo/50" />
            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-hilo/50" />
          </div>
        </div>
      ))}
    </div>
  );
}
