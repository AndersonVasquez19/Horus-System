'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { Button } from '@/components/ui/button';
import { LONGITUD } from '@/lib/panel/reglas';
import { esquemaMotivo, MOTIVOS_FRECUENTES, type Motivo } from './esquemas';

/**
 * Rechazar, reversar, solicitar el reverso o anular: todas piden un motivo escrito, con atajos para los frecuentes (los
 * atajos solo rellenan el campo; la acción se ejecuta con el botón final). Al anular un pago de una matrícula con
 * certificado emitido, avisa y ofrece anularlo también.
 */
export function FormularioMotivo({
  motivo,
  certificado = null,
  onOcupado,
  onCerrar,
}: {
  motivo: Motivo;
  certificado?: string | null;
  onOcupado: (b: boolean) => void;
  onCerrar: () => void;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeAnularCertificado = usePuede('certificados.anular');
  const conCertificado = motivo.tipo === 'reversar' && certificado !== null;
  const [anularCertificado, setAnularCertificado] = useState(conCertificado && puedeAnularCertificado);
  const f = useFormularioPanel({
    esquema: esquemaMotivo,
    valores: { motivo: '' },
    onOcupado,
    enviar: (d) =>
      ejecutar<{ message: string }>(motivo.destino, 'POST', conCertificado ? { motivo: d.motivo, anular_certificado: anularCertificado } : { motivo: d.motivo }),
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r.message);
      router.refresh();
    },
  });

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      {conCertificado ? (
        <Alerta tipo="aviso" titulo={`Esta matrícula tiene el certificado ${certificado}`}>
          {puedeAnularCertificado ? (
            <Casilla
              etiqueta="Anular también el certificado"
              ayuda="Si lo dejas sin marcar, el certificado sigue vigente aunque el cobro quede pendiente."
              checked={anularCertificado}
              onChange={(e) => setAnularCertificado(e.target.checked)}
            />
          ) : (
            <p>Seguirá vigente: pide a quien pueda anular certificados que lo revise.</p>
          )}
        </Alerta>
      ) : null}
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">Motivos frecuentes</p>
        <div className="flex flex-wrap gap-1.5">
          {MOTIVOS_FRECUENTES[motivo.tipo].map((texto) => (
            <Button
              key={texto}
              type="button"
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
