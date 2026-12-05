import { CheckCircle2, Info, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { estado } from '@/lib/panel/estados';
import type { EstadoSalud, ResumenSalud } from './tipos';

const ICONOS: Record<EstadoSalud, { Icono: LucideIcon; clase: string }> = {
  ok: { Icono: CheckCircle2, clase: 'text-success-fg' },
  info: { Icono: Info, clase: 'text-muted-foreground' },
  alerta: { Icono: TriangleAlert, clase: 'text-warning-fg' },
  error: { Icono: XCircle, clase: 'text-danger-fg' },
};

/** Estado general del sistema (etiqueta para la cabecera de la sección). */
export function EstadoGeneralSalud({ resumen }: { resumen: ResumenSalud }) {
  return <EtiquetaEstado dominio="salud" valor={resumen.estado} />;
}

/**
 * Comprobaciones operativas (base de datos, tareas programadas, cola, disco, respaldo). Solo texto y estados: Laravel no
 * entrega datos personales aquí. Se calcula al abrir la página, no en tiempo real.
 */
export function SaludSistema({ resumen }: { resumen: ResumenSalud }) {
  return (
    <ul aria-label="Comprobaciones del sistema" className="divide-y divide-border text-sm">
      {resumen.comprobaciones.map((c) => {
        const { Icono, clase } = ICONOS[c.estado];
        return (
          <li key={c.clave} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
            <Icono className={`mt-0.5 size-4 shrink-0 ${clase}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-medium text-foreground">
                {c.etiqueta}
                <span className="sr-only">: {estado('salud', c.estado).texto}</span>
              </p>
              <p className="text-xs text-muted-foreground">{c.detalle}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
