import Link from 'next/link';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { ConvocatoriaResumen } from '@/features/academico/tipos';
import { etiqueta, fecha, numero } from '@/lib/panel/formato';

/** Pestaña «Ediciones»: las más recientes del curso, cada una con enlace a su ficha. */
export function EdicionesCurso({ cursoId, ediciones, total }: { cursoId: number; ediciones: ConvocatoriaResumen[]; total: number }) {
  return (
    <section aria-labelledby="ficha-ediciones" className="overflow-hidden rounded-xl border border-panel-border bg-panel-surface shadow-sm">
      <div className="p-4">
        <h3 id="ficha-ediciones" className="font-heading text-base font-semibold text-panel-text">Ediciones del curso</h3>
        <p className="text-xs text-panel-muted">
          {numero(total)} {total === 1 ? 'edición registrada' : 'ediciones registradas'}
          {total > ediciones.length ? ` · se muestran las ${numero(ediciones.length)} más recientes` : ''}
        </p>
        <Link href={`/admin/academico/convocatorias?curso_id=${cursoId}`} className="mt-1 inline-block text-xs font-semibold text-academico-700 hover:underline">
          Ver todas en Ediciones
        </Link>
      </div>

      {ediciones.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-panel-muted">Este curso todavía no tiene ediciones.</p>
      ) : (
        <Tabla plana titulo="Ediciones del curso" columnas={['Edición', 'Periodo', 'Estado', { texto: 'Cupos libres', derecha: true }]}>
          {ediciones.map((edicion) => (
            <tr key={edicion.identificador}>
              <td className="px-4 py-3">
                <Link href={`/admin/academico/convocatorias/${edicion.identificador}`} className="font-semibold text-academico-700 hover:underline">
                  {edicion.codigo}
                </Link>
                <p className="text-xs text-panel-muted">{etiqueta('modalidad', edicion.modalidad)}</p>
                {(edicion.avisos ?? []).map((aviso) => (
                  <div key={aviso} className="mt-1">
                    <Insignia color="ambar">{aviso}</Insignia>
                  </div>
                ))}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(edicion.fecha_inicio)} – {fecha(edicion.fecha_fin)}</td>
              <td className="px-4 py-3">
                <Insignia color={colorEstado(edicion.estado)}>{etiqueta('estadoConvocatoria', edicion.estado)}</Insignia>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-panel-muted">
                {numero(edicion.cupos.disponibles)} de {numero(edicion.cupos.maximos)}
              </td>
            </tr>
          ))}
        </Tabla>
      )}
    </section>
  );
}
