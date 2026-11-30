import Link from 'next/link';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, numero } from '@/lib/panel/formato';

/** Pestaña «Estudiantes»: matrículas vigentes del curso y su descarga. */
export function EstudiantesCurso({ curso }: { curso: CursoDetalle }) {
  return (
    <section aria-labelledby="ficha-estudiantes" className="overflow-hidden rounded-xl border border-panel-border bg-panel-surface shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div>
          <h3 id="ficha-estudiantes" className="font-heading text-base font-semibold text-panel-text">Estudiantes matriculados</h3>
          <p className="text-xs text-panel-muted">
            {numero(curso.matriculas_activas)} matrículas vigentes (sin anuladas ni eliminadas)
            {curso.matriculas_activas > curso.estudiantes.length ? ` · se muestran las primeras ${numero(curso.estudiantes.length)}` : ''}
          </p>
          <Link href={`/admin/academico/matriculas?curso_id=${curso.id}`} className="mt-1 inline-block text-xs font-semibold text-academico-700 hover:underline">
            Ver todas las matrículas del curso
          </Link>
        </div>
        <BotonExportarListado
          ruta={`academico/cursos/${curso.id}/estudiantes/excel`}
          rutaPdf={`academico/cursos/${curso.id}/estudiantes/pdf`}
          permiso="matriculas.exportar-listas"
        />
      </div>

      {curso.estudiantes.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-panel-muted">Este curso todavía no tiene estudiantes matriculados.</p>
      ) : (
        <Tabla plana titulo="Estudiantes matriculados en el curso" columnas={['Estudiante', 'Matrícula', 'Fecha']}>
          {curso.estudiantes.map((estudiante) => (
            <tr key={estudiante.matricula_id}>
              <td className="px-4 py-3 font-medium text-panel-text">
                <Link href={`/admin/academico/estudiantes/${estudiante.id}`} className="hover:text-academico-800 hover:underline">
                  {estudiante.nombre}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Link href={`/admin/academico/matriculas/${estudiante.matricula_id}`} className="inline-flex items-center gap-2 hover:underline">
                  <Insignia color={colorEstado(estudiante.estado_matricula)}>{etiqueta('estadoMatricula', estudiante.estado_matricula)}</Insignia>
                  <span className="text-xs text-academico-700">#{estudiante.matricula_id}</span>
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(estudiante.fecha_matricula)}</td>
            </tr>
          ))}
        </Tabla>
      )}
    </section>
  );
}
