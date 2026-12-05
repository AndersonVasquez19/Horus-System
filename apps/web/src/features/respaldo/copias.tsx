'use client';

import { Database, Download, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Button } from '@/components/ui/button';
import { COPIA_GRANDE_BYTES, tamanoArchivo } from './exportacion';
import type { DatosCopias } from './tipos';

/**
 * Copias locales de la base de datos (`horus:respaldo`). Solo las descarga quien tiene `respaldo.exportar`; Laravel
 * verifica la suma SHA-256 antes de entregar cada archivo y audita la descarga.
 */
export function CopiasBaseDatos({ datos }: { datos: DatosCopias }) {
  const puede = usePuede('respaldo.exportar');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [descargando, setDescargando] = useState<string | null>(null);
  const { copias, programado, retencion_dias, minimo } = datos;

  async function bajar(nombre: string) {
    setDescargando(nombre);
    const r = await descargar(`compartido/respaldo/copias/${encodeURIComponent(nombre)}`, 'GET');
    setDescargando(null);
    if (r.ok) mostrar('exito', 'Descarga lista. Quedó registrada en el historial de actividad.');
    else mostrar('error', r.error.message);
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {programado ? 'El respaldo diario está programado.' : 'El respaldo programado está apagado: las copias se crean con el comando del servidor.'} Se conservan{' '}
        {retencion_dias} días y siempre las {minimo} más recientes.
      </p>
      {copias.some((c) => c.bytes > COPIA_GRANDE_BYTES) ? (
        <p className="rounded-control border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Las copias grandes pueden no descargarse por el panel (el puente web las carga en memoria y corta a los 30 s). Si falla, toma la copia
          directamente del servidor.
        </p>
      ) : null}
      {copias.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay copias de la base de datos.</p>
      ) : (
        <ul aria-label="Copias disponibles" className="divide-y divide-border text-sm">
          {copias.map((c) => (
            <li key={c.nombre} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="flex min-w-0 items-start gap-2.5">
                <Database className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium text-foreground tabular">{c.fecha_local}</p>
                  <p className="text-xs break-words text-muted-foreground">
                    {tamanoArchivo(c.bytes)}
                    {c.sha256 ? (
                      <>
                        {' · sha256 '}
                        <span className="font-panel-mono">{c.sha256.slice(0, 12)}…</span>
                      </>
                    ) : (
                      ' · sin suma de verificación'
                    )}
                  </p>
                </div>
              </div>
              {puede ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={descargando !== null}
                  aria-label={`Descargar la copia del ${c.fecha_local}`}
                  onClick={() => void bajar(c.nombre)}
                >
                  {descargando === c.nombre ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                  Descargar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
