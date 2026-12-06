import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { Button } from '@/components/ui/button';
import { BotonNuevaConvocatoria } from '@/features/academico/convocatorias/formulario-convocatoria';
import type { ConvocatoriaResumen, CursoResumen } from '@/features/academico/tipos';
import { etiqueta, fecha, numero, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

const COLUMNAS: readonly ColumnaTabla<ConvocatoriaResumen>[] = [
  {
    id: 'convocatoria',
    cabecera: 'Convocatoria',
    principal: true,
    celda: (c) => (
      <div className="min-w-0">
        <Link href={rutas.convocatorias.detalle(c.identificador)} className="font-panel-mono font-medium text-foreground hover:text-primary">
          {c.codigo}
        </Link>
        <p className="mt-0.5 text-xs text-muted-foreground">{etiqueta('modalidad', c.modalidad)}</p>
        {(c.avisos ?? []).length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {(c.avisos ?? []).map((aviso) => (
              <EtiquetaTono key={aviso} tono="aviso" texto={aviso} />
            ))}
          </div>
        ) : null}
      </div>
    ),
  },
  {
    id: 'periodo',
    cabecera: 'Periodo',
    celda: (c) => (
      <span className="whitespace-nowrap text-muted-foreground tabular">
        {fecha(c.fecha_inicio)} – {fecha(c.fecha_fin)}
      </span>
    ),
  },
  { id: 'estado', cabecera: 'Estado', celda: (c) => <EtiquetaEstado dominio="convocatoria" valor={c.estado} /> },
  {
    id: 'cupos',
    cabecera: 'Cupos libres',
    alinear: 'derecha',
    celda: (c) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {numero(c.cupos.disponibles)} de {numero(c.cupos.maximos)}
      </span>
    ),
  },
];

type CursoDeLaFicha = Pick<CursoResumen, 'id' | 'codigo' | 'nombre' | 'modalidad' | 'estado' | 'eliminado'>;

/**
 * Pestaña «Convocatorias»: las más recientes del curso, cada una con enlace a su ficha. Los cupos viven aquí: para
 * matricular hace falta una convocatoria abierta o en curso con cupo libre, así que se puede crear desde la propia ficha.
 */
export function ConvocatoriasCurso({ curso, convocatorias, total }: { curso: CursoDeLaFicha; convocatorias: ConvocatoriaResumen[]; total: number }) {
  const recorte = total > convocatorias.length ? ` · se muestran las ${convocatorias.length} más recientes` : '';
  // Laravel solo admite convocatorias nuevas para cursos activos y no archivados.
  const admiteNueva = curso.estado === 'activo' && !curso.eliminado;
  const nueva = admiteNueva ? <BotonNuevaConvocatoria cursoInicial={{ id: curso.id, codigo: curso.codigo, nombre: curso.nombre, modalidad: curso.modalidad }} /> : null;
  return (
    <Seccion
      id="ficha-convocatorias"
      titulo="Convocatorias del curso"
      descripcion={`${plural(total, 'convocatoria registrada', 'convocatorias registradas')}${recorte}`}
      acciones={
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={rutas.convocatorias.listado({ curso_id: curso.id })}>
              <CalendarDays aria-hidden="true" /> Ver todas
            </Link>
          </Button>
          {convocatorias.length > 0 ? nueva : null}
        </div>
      }
      sinRelleno
    >
      {convocatorias.length === 0 ? (
        <EstadoVacio
          integrado
          titulo="Este curso todavía no tiene convocatorias"
          texto={
            admiteNueva
              ? 'Los cupos y las fechas se definen en cada convocatoria. Crea una para poder matricular estudiantes en este curso.'
              : 'Los cupos y las fechas se definen en cada convocatoria. Activa el curso para poder crear una.'
          }
          accion={nueva}
        />
      ) : (
        <div className="border-t border-border">
          <TablaDatos plana titulo="Convocatorias del curso" columnas={COLUMNAS} filas={convocatorias} clave={(c) => c.identificador} anchoMinimo="36rem" />
        </div>
      )}
    </Seccion>
  );
}
