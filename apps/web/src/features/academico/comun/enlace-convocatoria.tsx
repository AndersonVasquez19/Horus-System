import Link from 'next/link';

import { rutas } from '@/lib/panel/rutas';

/**
 * Código de una convocatoria enlazado a su ficha. Una convocatoria eliminada ya no tiene ficha (el enlace daría 404), pero las
 * matrículas históricas conservan el vínculo: se muestra el código en texto plano con la aclaración.
 */
export function EnlaceConvocatoria({
  convocatoria,
  className,
}: {
  convocatoria: { identificador: string; codigo: string; eliminada?: boolean };
  className?: string;
}) {
  if (convocatoria.eliminada) {
    return (
      <span className="font-panel-mono text-muted-foreground" title="Esta convocatoria fue eliminada">
        {convocatoria.codigo} <span className="font-sans text-xs">(eliminada)</span>
      </span>
    );
  }
  return (
    <Link href={rutas.convocatorias.detalle(convocatoria.identificador)} className={className}>
      {convocatoria.codigo}
    </Link>
  );
}
