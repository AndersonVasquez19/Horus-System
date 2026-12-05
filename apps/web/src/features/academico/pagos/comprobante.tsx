'use client';

import { Download, Eye, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import type { ImagenRepetida, TransaccionPagoVista } from '@/features/academico/tipos';
import { ACEPTA_CAPTURA, validarCaptura } from '@/lib/panel/captura';
import { fecha } from '@/lib/panel/formato';

/** La captura se sirve por el BFF con la sesión: no hay URL pública. `no-store` y `nosniff` los pone Laravel. */
const urlComprobante = (identificador: string) => `/api/bff/panel/academico/pagos/transacciones/${identificador}/comprobante`;

/** Aviso (no bloquea): la misma captura ya respalda otro pago vigente. Decide quien confirma. */
export function AvisoCapturaRepetida({ repetida }: { repetida: ImagenRepetida }) {
  return (
    <Alerta tipo="error">
      Esta misma captura ya respalda un pago de la matrícula #{repetida.matricula_id} ({fecha(repetida.fecha_pago)}). Puede ser un error o un intento de
      cobrar dos veces: revisa ambos pagos antes de confirmar.
    </Alerta>
  );
}

/** Ver la captura del comprobante (solo con `pagos.ver`) y adjuntar o reemplazar la de un pago por confirmar. */
export function ComprobanteTransaccion({ transaccion: t, puedeAdjuntar }: { transaccion: TransaccionPagoVista; puedeAdjuntar: boolean }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { subir } = useOperacionPanel();
  const puedeVer = usePuede('pagos.ver');
  const [viendo, setViendo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const url = urlComprobante(t.identificador);
  const visible = t.tiene_comprobante && puedeVer;

  async function adjuntar(archivo: File | undefined) {
    if (!archivo) return;
    const problema = validarCaptura(archivo);
    if (problema) return setError(problema);
    setSubiendo(true);
    setError(null);
    const formulario = new FormData();
    formulario.append('imagen', archivo);
    const r = await subir<{ message: string }>(`academico/pagos/transacciones/${t.identificador}/comprobante`, formulario);
    setSubiendo(false);
    if (entrada.current) entrada.current.value = '';
    if (!r.ok) return setError(r.error.message);
    mostrar('exito', r.datos.message);
    router.refresh();
  }

  return (
    <>
      {error ? (
        <p role="alert" className="w-full text-sm text-danger-fg">
          {error}
        </p>
      ) : null}
      {visible && t.tipo_comprobante === 'pdf' ? (
        // Un PDF solo se descarga: nunca se abre dentro del navegador.
        <Button variant="outline" size="sm" asChild>
          <a href={url} download="comprobante-de-pago.pdf">
            <Download aria-hidden="true" />
            Descargar PDF
          </a>
        </Button>
      ) : null}
      {visible && t.tipo_comprobante !== 'pdf' ? (
        <Button variant="outline" size="sm" onClick={() => setViendo(true)}>
          <Eye aria-hidden="true" />
          Ver comprobante
        </Button>
      ) : null}
      {puedeAdjuntar ? (
        <>
          <input ref={entrada} type="file" accept={ACEPTA_CAPTURA} className="sr-only" aria-label="Elegir comprobante (captura o PDF)" onChange={(e) => void adjuntar(e.target.files?.[0])} />
          <Button variant="outline" size="sm" disabled={subiendo} onClick={() => entrada.current?.click()}>
            <Upload aria-hidden="true" />
            {subiendo ? 'Subiendo…' : t.tiene_comprobante ? 'Reemplazar comprobante' : 'Adjuntar comprobante'}
          </Button>
        </>
      ) : null}
      <Dialogo abierto={viendo} titulo="Comprobante de pago" onCerrar={() => setViendo(false)}>
        {viendo ? (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button variant="outline" size="sm" asChild>
                <a href={url} download={`comprobante-de-pago-${t.identificador}`}>
                  <Download aria-hidden="true" />
                  Descargar imagen
                </a>
              </Button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Captura del comprobante de pago" className="mx-auto max-h-[70vh] w-auto rounded-control border border-border" />
          </div>
        ) : null}
      </Dialogo>
    </>
  );
}
