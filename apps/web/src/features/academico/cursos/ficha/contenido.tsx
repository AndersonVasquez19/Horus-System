import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { Alerta } from '@/components/shared/ui/alerta';
import { Pestanas, type ElementoPestana } from '@/components/panel/pestanas';
import { HistorialEntidad } from '@/features/academico/comun/historial';
import { estadoWeb } from '@/features/academico/cursos/publicacion/comun';
import type { ConvocatoriaResumen, CursoDetalle } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { ConvocatoriasCurso } from './convocatorias';
import { EstudiantesCurso } from './estudiantes';
import { ResumenCurso } from './resumen';

const CONVOCATORIAS_EN_FICHA = 20;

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

  const [resultado, resultadoConvocatorias] = await Promise.all([
    consultarPanel<{ data: CursoDetalle }>(`academico/cursos/${id}`, volverA),
    consultarPanel<{ data: ConvocatoriaResumen[]; meta: { total: number } }>(
      `academico/convocatorias?curso_id=${id}&sort=-inicio&per_page=${CONVOCATORIAS_EN_FICHA}`,
      volverA,
    ),
  ]);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="El curso no existe" texto="Puede que se haya escrito mal la dirección." />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const curso = resultado.datos.data;

  const pestanas: ElementoPestana[] = [
    { id: 'resumen', etiqueta: 'Resumen', contenido: <ResumenCurso curso={curso} /> },
    { id: 'estudiantes', etiqueta: 'Estudiantes', insignia: curso.matriculas_activas, contenido: <EstudiantesCurso curso={curso} /> },
  ];
  // Sin `convocatorias.ver` la pestaña no aparece; si la consulta falla, se dice en lugar de ocultarla.
  if (resultadoConvocatorias.estado !== 'prohibido') {
    pestanas.push({
      id: 'convocatorias',
      etiqueta: 'Convocatorias',
      ...(resultadoConvocatorias.estado === 'ok' ? { insignia: resultadoConvocatorias.datos.meta.total } : {}),
      contenido:
        resultadoConvocatorias.estado === 'ok' ? (
          <ConvocatoriasCurso curso={curso} convocatorias={resultadoConvocatorias.datos.data} total={resultadoConvocatorias.datos.meta.total} />
        ) : (
          <EstadoError integrado texto="No se pudieron cargar las convocatorias del curso." />
        ),
    });
  }
  pestanas.push({
    id: 'historial',
    etiqueta: 'Historial',
    insignia: curso.historial.length,
    contenido: (
      <Seccion id="ficha-historial" titulo="Historial" descripcion="Operaciones registradas en la auditoría.">
        <HistorialEntidad entidad="curso" eventos={curso.historial} />
      </Seccion>
    ),
  });

  const cabecera = (
    <div className="space-y-3 pb-1">
      <div className="min-w-0">
        <p className="text-xl font-semibold tracking-tight wrap-break-word text-foreground">{curso.nombre}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="font-panel-mono text-xs">{curso.codigo}</span>
          {curso.eliminado ? (
            <>
              <EtiquetaTono tono="peligro" texto="Eliminado" />
              <EtiquetaTono tono="neutro" texto="Oculto en la web" />
            </>
          ) : (
            <>
              <EtiquetaEstado dominio="curso" valor={curso.estado} />
              <EtiquetaEstado dominio="publicacionWeb" valor={estadoWeb(curso)} />
            </>
          )}
        </div>
      </div>

      {curso.eliminado ? <Alerta tipo="aviso">Este curso está eliminado: no aparece en los listados, no admite nuevas matrículas y no se ve en la web ni en el chatbot. Si lo restauras, su ficha pública vuelve tal como estaba.</Alerta> : null}
    </div>
  );

  return (
    <div>
      <Pestanas cabeceraFija={cabecera} etiquetaAria={`Secciones del curso ${curso.codigo}`} elementos={pestanas} />
    </div>
  );
}
