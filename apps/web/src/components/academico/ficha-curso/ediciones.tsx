import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { ConvocatoriaResumen } from '@/features/academico/tipos';
import { etiqueta, fecha, numero } from '@/lib/panel/formato';
import { BloqueFicha, CLASE_ENLACE_BOTON, VacioFicha } from '@/components/shared/ficha/bloque';

/** Pestaña «Ediciones»: las más recientes del curso, cada una con enlace a su ficha. */
export function EdicionesCurso({ cursoId, ediciones, total }: { cursoId: number; ediciones: ConvocatoriaResumen[]; total: number }) {
  return (
    <BloqueFicha
      id="ficha-ediciones"
      titulo="Convocatorias del curso"
      descripcion={
        <>
          {numero(total)} {total === 1 ? 'convocatoria registrada' : 'convocatorias registradas'}
          {total > ediciones.length ? ` · se muestran las ${numero(ediciones.length)} más recientes` : ''}
        </>
      }
      acciones={
        <Link href={`/admin/academico/convocatorias?curso_id=${cursoId}`} className={CLASE_ENLACE_BOTON}>
          <CalendarDays className="h-4 w-4" aria-hidden="true" /> Ver todas en Convocatorias
        </Link>
      }
      sinRelleno
    >
      {ediciones.length === 0 ? (
        <VacioFicha
          icono={<CalendarDays className="h-6 w-6" aria-hidden="true" />}
          titulo="Este curso todavía no tiene convocatorias"
          texto="Una edición es una convocatoria del curso con sus fechas y cupos. Créala con «Nueva edición», arriba."
        />
      ) : (
        <Tabla plana titulo="Convocatorias del curso" columnas={['Convocatoria', 'Periodo', 'Estado', { texto: 'Cupos libres', derecha: true }]}>
          {ediciones.map((edicion) => (
            <tr key={edicion.identificador} className="align-top hover:bg-academico-50/50">
              <td className="px-5 py-3.5">
                <Link href={`/admin/academico/convocatorias/${edicion.identificador}`} className="font-semibold text-academico-700 hover:underline">
                  {edicion.codigo}
                </Link>
                <p className="mt-0.5 text-xs text-panel-muted">{etiqueta('modalidad', edicion.modalidad)}</p>
                {(edicion.avisos ?? []).length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(edicion.avisos ?? []).map((aviso) => <Insignia key={aviso} color="ambar">{aviso}</Insignia>)}
                  </div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-panel-muted">{fecha(edicion.fecha_inicio)} – {fecha(edicion.fecha_fin)}</td>
              <td className="px-5 py-3.5">
                <Insignia color={colorEstado(edicion.estado)}>{etiqueta('estadoConvocatoria', edicion.estado)}</Insignia>
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums text-panel-muted">
                {numero(edicion.cupos.disponibles)} de {numero(edicion.cupos.maximos)}
              </td>
            </tr>
          ))}
        </Tabla>
      )}
    </BloqueFicha>
  );
}
