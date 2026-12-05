import Link from 'next/link';
import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { Seccion } from '@/components/panel/seccion';
import { Skeleton } from '@/components/ui/skeleton';
import { FormularioBusqueda } from '@/features/academico/busqueda/formulario';
import { agruparResultados, MAXIMO_BUSQUEDA, MINIMO_BUSQUEDA, type GruposBusqueda } from '@/features/academico/busqueda/grupos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { parametro, type ParametrosUrl } from '@/lib/panel/listado';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Buscar · Gestión académica' };

export default function BuscarPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  return (
    <>
      <CabeceraPagina
        titulo="Buscar"
        descripcion="Estudiantes, cursos, matrículas, convocatorias, pagos, certificados y reclamaciones, por DNI, teléfono, nombre, código o número."
      />
      <Suspense fallback={<Skeleton className="h-40 rounded-card" aria-label="Buscando" />}>
        <Resultados searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Resultados({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const q = parametro(await searchParams, 'q').slice(0, MAXIMO_BUSQUEDA);

  if (q.length < MINIMO_BUSQUEDA) {
    return (
      <div className="space-y-3">
        <FormularioBusqueda valor={q} />
        <p className="text-sm text-muted-foreground">Escribe al menos {MINIMO_BUSQUEDA} caracteres para buscar.</p>
      </div>
    );
  }

  const resultado = await consultarPanel<{ data: { consulta: string; grupos: GruposBusqueda } }>(`academico/busqueda?q=${encodeURIComponent(q)}`, rutas.buscar(q));
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { grupos } = resultado.datos.data;
  const conResultados = agruparResultados(grupos, q);

  return (
    <div className="space-y-6">
      <FormularioBusqueda valor={q} />
      {Object.keys(grupos).length === 0 ? (
        <EstadoSinResultados titulo="No hay módulos donde buscar" texto="Tu cuenta no tiene permisos para buscar en ningún módulo." />
      ) : conResultados.length === 0 ? (
        <EstadoSinResultados titulo={`Nada coincide con «${q}»`} texto="Prueba con el DNI completo, un apellido o el código de la convocatoria." />
      ) : (
        <>
          {conResultados.map((g) => (
            <Seccion
              key={g.id}
              id={`grupo-${g.id}`}
              titulo={g.titulo}
              sinRelleno
              acciones={
                <Link href={g.verTodos} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                  Ver todos<span className="sr-only"> en {g.titulo}</span>
                </Link>
              }
            >
              <ul className="divide-y divide-border border-t border-border">
                {g.items.map((r) => (
                  <li key={r.clave}>
                    <Link
                      href={r.href}
                      className="flex flex-col gap-0.5 px-5 py-3 transition-colors duration-150 hover:bg-muted/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <span className="font-medium text-foreground">{r.texto}</span>
                      {r.detalle ? <span className="text-sm text-muted-foreground">{r.detalle}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Seccion>
          ))}
          <p className="text-xs text-muted-foreground">Se muestran hasta 5 resultados por grupo.</p>
        </>
      )}
    </div>
  );
}
