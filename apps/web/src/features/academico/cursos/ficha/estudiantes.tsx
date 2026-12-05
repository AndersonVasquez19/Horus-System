import { ListChecks } from 'lucide-react';
import Link from 'next/link';
import { EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Button } from '@/components/ui/button';
import type { CursoDetalle } from '@/features/academico/tipos';
import { fecha, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

type Inscrito = CursoDetalle['estudiantes'][number];

const COLUMNAS: readonly ColumnaTabla<Inscrito>[] = [
  {
    id: 'estudiante',
    cabecera: 'Estudiante',
    principal: true,
    celda: (e) => (
      <Link href={rutas.estudiantes.detalle(e.id)} className="font-medium text-foreground hover:text-primary">
        {e.nombre}
      </Link>
    ),
  },
  {
    id: 'matricula',
    cabecera: 'Matrícula',
    celda: (e) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <EtiquetaEstado dominio="matricula" valor={e.estado_matricula} />
        <Link href={rutas.matriculas.detalle(e.matricula_id)} className="font-panel-mono text-xs text-primary tabular hover:underline">
          #{e.matricula_id}
        </Link>
      </span>
    ),
  },
  { id: 'fecha', cabecera: 'Fecha', celda: (e) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(e.fecha_matricula)}</span> },
];

/** Pestaña «Estudiantes»: matrículas vigentes del curso y su descarga. */
export function EstudiantesCurso({ curso }: { curso: CursoDetalle }) {
  const total = curso.matriculas_activas;
  const recorte = total > curso.estudiantes.length ? ` · se muestran las primeras ${curso.estudiantes.length}` : '';

  return (
    <Seccion
      id="ficha-estudiantes"
      titulo="Estudiantes matriculados"
      descripcion={`${plural(total, 'matrícula vigente', 'matrículas vigentes')} (sin anuladas ni eliminadas)${recorte}`}
      acciones={
        <>
          <Button asChild variant="outline" size="sm">
            <Link href={rutas.matriculas.listado({ curso_id: curso.id })}>
              <ListChecks aria-hidden="true" /> Ver matrículas
            </Link>
          </Button>
          {curso.estudiantes.length > 0 ? (
            <BotonExportarListado ruta={`academico/cursos/${curso.id}/estudiantes/excel`} rutaPdf={`academico/cursos/${curso.id}/estudiantes/pdf`} permiso="matriculas.exportar-listas" />
          ) : null}
        </>
      }
      sinRelleno
    >
      {curso.estudiantes.length === 0 ? (
        <EstadoVacio integrado titulo="Este curso todavía no tiene estudiantes matriculados" texto="Matricula al primero desde el menú ⋯ de su fila en Cursos o desde Matrículas." />
      ) : (
        <div className="border-t border-border">
          <TablaDatos plana titulo="Estudiantes matriculados en el curso" columnas={COLUMNAS} filas={curso.estudiantes} clave={(e) => e.matricula_id} anchoMinimo="32rem" />
        </div>
      )}
    </Seccion>
  );
}
