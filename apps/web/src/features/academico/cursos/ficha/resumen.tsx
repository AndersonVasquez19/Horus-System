import { ListaDatos, Seccion } from '@/components/panel/seccion';
import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import type { CursoDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, moneda, numero } from '@/lib/panel/formato';
import { CompartirCurso } from '../acciones';

/** Pestaña «Resumen»: las cifras del curso, sus datos académicos y lo que se comparte con quien pide informes. */
export function ResumenCurso({ curso }: { curso: CursoDetalle }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <TarjetaKpi etiqueta="Precio" valor={moneda(curso.precio)} />
        <TarjetaKpi etiqueta="Duración" valor={`${numero(curso.duracion_horas)} h`} />
        <TarjetaKpi etiqueta="Modalidad" valor={etiqueta('modalidad', curso.modalidad)} />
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

      {!curso.eliminado ? (
        <Seccion id="ficha-compartir" titulo="Compartir" descripcion="Para responder a quien pide informes.">
          <div className="flex flex-wrap gap-2">
            <CompartirCurso curso={curso} />
          </div>
        </Seccion>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Registrado el {fecha(curso.creado_en)} · Última actualización el {fecha(curso.actualizado_en)}
      </p>
    </div>
  );
}
