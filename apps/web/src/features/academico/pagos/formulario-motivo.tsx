'use client';

import { useRouter } from 'next/navigation';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { Button } from '@/components/ui/button';
import { LONGITUD } from '@/lib/panel/reglas';
import { esquemaMotivo, MOTIVOS_FRECUENTES, type Motivo } from './esquemas';

/** Rechazar, reversar, solicitar el reverso o anular: todas piden un motivo escrito, con atajos para los frecuentes. */
export function FormularioMotivo({ motivo, onOcupado, onCerrar }: { motivo: Motivo; onOcupado: (b: boolean) => void; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const f = useFormularioPanel({
    esquema: esquemaMotivo,
    valores: { motivo: '' },
    onOcupado,
    enviar: (d) => ejecutar<{ message: string }>(motivo.destino, 'POST', { motivo: d.motivo }),
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r.message);
      router.refresh();
    },
  });

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">Motivos frecuentes</p>
        <div className="flex flex-wrap gap-1.5">
          {MOTIVOS_FRECUENTES[motivo.tipo].map((texto) => (
            <Button
              key={texto}
              variant="outline"
              size="xs"
              className="h-auto min-h-7 py-1 whitespace-normal text-left"
              onClick={() => f.form.setValue('motivo', texto, { shouldValidate: true, shouldDirty: true })}
            >
              {texto}
            </Button>
          ))}
        </div>
      </div>
      <Campo etiqueta="Motivo" {...f.registro('motivo')} error={f.error('motivo')} maxLength={LONGITUD.motivoPago.max} />
      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCerrar} disabled={f.guardando}>
          Volver
        </Boton>
        <Boton type="submit" variante="peligro" cargando={f.guardando}>
          {motivo.boton}
        </Boton>
      </div>
    </form>
  );
}
