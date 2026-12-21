import { ListaDatos, Seccion } from '@/components/panel/seccion';
import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, moneda, numero, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { CompartirCurso, SeccionEliminarCurso, SeccionPublicacionWeb } from '../acciones';

/** Pestaña «Resumen»: las cifras del curso, sus datos académicos y lo que se comparte con quien pide informes. */
export function ResumenCurso({ curso }: { curso: CursoDetalle }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <TarjetaKpi etiqueta="Precio" valor={moneda(curso.precio)} />
        <TarjetaKpi etiqueta="Duración" valor={`${numero(curso.duracion_horas)} h`} />
        <TarjetaKpi etiqueta="Modalidad" valor={etiqueta('modalidad', curso.modalidad)} />
        {/* Los cupos viven en las convocatorias: el curso solo resume las abiertas o en curso con cupo libre. */}
        <TarjetaKpi
          etiqueta="Cupos libres"
          valor={numero(curso.cupos_libres)}
          detalle={
            curso.convocatorias_abiertas > 0
              ? `En ${plural(curso.convocatorias_abiertas, 'convocatoria abierta', 'convocatorias abiertas')}`
              : 'Sin convocatorias abiertas: crea o abre una para matricular'
          }
          href={rutas.convocatorias.listado({ curso_id: curso.id })}
        />
      </div>

      <Seccion id="ficha-datos" titulo="Datos académicos">
        <ListaDatos
          filas={[
            ['Categoría', etiqueta('categoria', curso.categoria)],
            ['Horario', curso.horario || '—'],
            ['Descripción', <span key="descripcion" className="block max-w-3xl font-normal leading-relaxed whitespace-pre-line">{curso.descripcion || '—'}</span>],
          ]}
        />
      </Seccion>

      {!curso.eliminado ? <SeccionPublicacionWeb curso={curso} /> : null}

      {!curso.eliminado ? (
        <Seccion id="ficha-compartir" titulo="Compartir" descripcion="Para responder a quien pide informes.">
          <div className="flex flex-wrap gap-2">
            <CompartirCurso curso={curso} />
          </div>
        </Seccion>
      ) : null}

      <SeccionEliminarCurso curso={curso} />

      <p className="text-xs text-muted-foreground">
        Registrado el {fecha(curso.creado_en)} · Última actualización el {fecha(curso.actualizado_en)}
      </p>
    </div>
  );
}
