import { HistorialAcademico } from '@/components/academico/historial-academico';
import { Alerta } from '@/components/shared/ui/alerta';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Pestanas, type ElementoPestana } from '@/components/shared/ui/pestanas';
import type { ConvocatoriaResumen, CursoDetalle } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { etiqueta } from '@/lib/panel/formato';
import { BloqueFicha } from '@/components/shared/ficha/bloque';
import { EdicionesCurso } from './ediciones';
import { EstudiantesCurso } from './estudiantes';
import { ResumenCurso } from './resumen';

const EDICIONES_EN_FICHA = 20;

/** Todo lo de un curso, ordenado en solo lectura: cabecera limpia y una pestaña por tema. Se pinta dentro del modal. */
export async function ContenidoFichaCurso({
  id,
  volverA,
}: {
  id: string;
  /** Dirección a la que volver si la sesión caducó. */
  volverA: string;
}) {
  if (!/^\d{1,10}$/.test(id)) return <EstadoSinResultados titulo="El curso no existe" />;

  const [resultado, resultadoEdiciones] = await Promise.all([
    consultarPanel<{ data: CursoDetalle }>(`academico/cursos/${id}`, volverA),
    consultarPanel<{ data: ConvocatoriaResumen[]; meta: { total: number } }>(
      `academico/convocatorias?curso_id=${id}&sort=-inicio&per_page=${EDICIONES_EN_FICHA}`,
      volverA,
    ),
  ]);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin/academico" />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="El curso no existe" />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const curso = resultado.datos.data;

  const pestanas: ElementoPestana[] = [
    { id: 'resumen', etiqueta: 'Resumen', contenido: <ResumenCurso curso={curso} /> },
    { id: 'estudiantes', etiqueta: 'Estudiantes', insignia: curso.matriculas_activas, contenido: <EstudiantesCurso curso={curso} /> },
  ];
  // Sin `convocatorias.ver` la pestaña no aparece; si la consulta falla, se dice en lugar de ocultarla.
  if (resultadoEdiciones.estado !== 'prohibido') {
    pestanas.push({
      id: 'ediciones',
      etiqueta: 'Convocatorias',
      ...(resultadoEdiciones.estado === 'ok' ? { insignia: resultadoEdiciones.datos.meta.total } : {}),
      contenido:
        resultadoEdiciones.estado === 'ok' ? (
          <EdicionesCurso cursoId={curso.id} ediciones={resultadoEdiciones.datos.data} total={resultadoEdiciones.datos.meta.total} />
        ) : (
          <EstadoError texto="No se pudieron cargar las convocatorias del curso." />
        ),
    });
  }
  pestanas.push({
    id: 'historial',
    etiqueta: 'Historial',
    insignia: curso.historial.length,
    contenido: (
      <BloqueFicha id="ficha-historial" titulo="Historial" descripcion="Operaciones registradas en la auditoría.">
        <HistorialAcademico entidad="curso" eventos={curso.historial} />
      </BloqueFicha>
    ),
  });

  const cabecera = (
    <div className="space-y-3 pb-1">
      <div className="min-w-0">
        <p className="break-words font-heading text-xl font-semibold text-panel-text">{curso.nombre}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-panel-muted">
          <span className="font-mono text-xs">{curso.codigo}</span>
          <Insignia color={colorEstado(curso.estado)}>{etiqueta('estadoCurso', curso.estado)}</Insignia>
          <Insignia color={curso.publicado ? 'verde' : 'gris'}>{curso.publicado ? 'Publicado' : 'Privado'}</Insignia>
          {curso.eliminado ? <Insignia color="rojo">Archivado</Insignia> : null}
        </div>
      </div>

      {curso.eliminado ? <Alerta tipo="aviso">Este curso está archivado: no aparece en los listados ni admite nuevas matrículas.</Alerta> : null}
    </div>
  );

  return (
    <div>
      <Pestanas cabeceraFija={cabecera} etiquetaAria={`Secciones del curso ${curso.codigo}`} elementos={pestanas} />
    </div>
  );
}
