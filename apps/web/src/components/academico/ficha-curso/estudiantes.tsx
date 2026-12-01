import { ListChecks, Users } from 'lucide-react';
import Link from 'next/link';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, numero } from '@/lib/panel/formato';
import { BloqueFicha, VacioFicha } from './bloque';

export const CLASE_ENLACE_BOTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-panel-border bg-panel-surface px-4 py-2.5 text-sm font-semibold text-panel-text outline-offset-2 transition hover:bg-academico-50 focus-visible:outline-2 focus-visible:outline-academico-700';

/** Pestaña «Estudiantes»: matrículas vigentes del curso y su descarga. */
export function EstudiantesCurso({ curso }: { curso: CursoDetalle }) {
  const total = curso.matriculas_activas;

  return (
    <BloqueFicha
      id="ficha-estudiantes"
      titulo="Estudiantes matriculados"
      descripcion={
        <>
          {numero(total)} {total === 1 ? 'matrícula vigente' : 'matrículas vigentes'} (sin anuladas ni eliminadas)
          {total > curso.estudiantes.length ? ` · se muestran las primeras ${numero(curso.estudiantes.length)}` : ''}
        </>
      }
      acciones={
        <>
          <Link href={`/admin/academico/matriculas?curso_id=${curso.id}`} className={CLASE_ENLACE_BOTON}>
            <ListChecks className="h-4 w-4" aria-hidden="true" /> Ver matrículas
          </Link>
          {curso.estudiantes.length > 0 ? (
            <BotonExportarListado
              ruta={`academico/cursos/${curso.id}/estudiantes/excel`}
              rutaPdf={`academico/cursos/${curso.id}/estudiantes/pdf`}
              permiso="matriculas.exportar-listas"
            />
          ) : null}
        </>
      }
      sinRelleno
    >
      {curso.estudiantes.length === 0 ? (
        <VacioFicha
          icono={<Users className="h-6 w-6" aria-hidden="true" />}
          titulo="Este curso todavía no tiene estudiantes matriculados"
          texto="Para inscribir al primero usa el botón «Matricular», arriba."
        />
      ) : (
        <Tabla plana ajustada titulo="Estudiantes matriculados en el curso" columnas={['Estudiante', 'Matrícula', 'Fecha']}>
          {curso.estudiantes.map((estudiante) => (
            <tr key={estudiante.matricula_id} className="hover:bg-academico-50/50">
              <td className="px-5 py-3.5 font-medium text-panel-text">
                <Link href={`/admin/academico/estudiantes/${estudiante.id}`} className="hover:text-academico-800 hover:underline">
                  {estudiante.nombre}
                </Link>
              </td>
              <td className="px-5 py-3.5">
                <Link href={`/admin/academico/matriculas/${estudiante.matricula_id}`} className="inline-flex flex-wrap items-center gap-2 hover:underline">
                  <Insignia color={colorEstado(estudiante.estado_matricula)}>{etiqueta('estadoMatricula', estudiante.estado_matricula)}</Insignia>
                  <span className="text-xs text-academico-700">#{estudiante.matricula_id}</span>
                </Link>
              </td>
              <td className="px-5 py-3.5 text-panel-muted sm:whitespace-nowrap">{fecha(estudiante.fecha_matricula)}</td>
            </tr>
          ))}
        </Tabla>
      )}
    </BloqueFicha>
  );
}
