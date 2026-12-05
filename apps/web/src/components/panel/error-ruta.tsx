'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { rutas } from '@/lib/panel/rutas';

/** Error inesperado de una ruta del panel (`error.tsx`). Nunca muestra el mensaje técnico: solo la referencia (`digest`). */
export function ErrorRutaPanel({ error, reintentar, volver = rutas.inicio }: { error: unknown; reintentar?: () => void; volver?: string }) {
  const referencia = error instanceof globalThis.Error ? (error as globalThis.Error & { digest?: string }).digest : undefined;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto my-8 flex max-w-lg flex-col items-center rounded-card border border-border bg-card px-6 py-10 text-center shadow-card">
      <span className="mb-4 flex size-10 items-center justify-center rounded-full bg-danger-bg text-danger-fg" aria-hidden="true">
        <AlertTriangle className="size-5" strokeWidth={1.75} />
      </span>
      <h1 className="text-lg font-semibold text-foreground">Algo salió mal en el panel</h1>
      <p className="mt-1 max-w-md text-sm text-pretty text-muted-foreground">No pudimos mostrar esta sección. Puedes intentarlo de nuevo o volver al inicio del panel.</p>
      {referencia ? <p className="mt-3 font-panel-mono text-xs text-muted-foreground">Referencia: {referencia}</p> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {reintentar ? (
          <Button onClick={reintentar}>
            <RotateCcw aria-hidden="true" />
            Intentar de nuevo
          </Button>
        ) : null}
        <Button variant="outline" asChild>
          <Link href={volver}>Volver al panel</Link>
        </Button>
      </div>
    </div>
  );
}
