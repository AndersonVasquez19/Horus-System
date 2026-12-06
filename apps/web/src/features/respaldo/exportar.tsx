'use client';

import { Download, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Seccion } from '@/components/panel/seccion';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Campo } from '@/components/shared/ui/campo';
import { Button } from '@/components/ui/button';
import { hoyLima, numero } from '@/lib/panel/formato';
import { clavesDePaquete, consultaExportacion, errorExportacion, PAQUETES, type Paquete } from './exportacion';
import type { SeccionRespaldo } from './tipos';

/**
 * ZIP de exportación administrativa: se elige un paquete por área y, si se quiere, un rango de fechas. Descargar exige
 * `respaldo.exportar`; sin él se ve qué incluye cada paquete pero no se puede pedir.
 */
export function ExportarDatos({ secciones }: { secciones: readonly SeccionRespaldo[] }) {
  const router = useRouter();
  const puede = usePuede('respaldo.exportar');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [paquete, setPaquete] = useState<Paquete>('todo');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const hoy = hoyLima();

  const registrosDe = (p: Paquete) => {
    const claves = new Set(clavesDePaquete(secciones, p));
    return secciones.filter((s) => claves.has(s.clave)).reduce((suma, s) => suma + (s.registros ?? 0), 0);
  };

  async function exportar() {
    const seleccionadas = clavesDePaquete(secciones, paquete);
    const problema = errorExportacion(seleccionadas, desde, hasta);
    setError(problema);
    if (problema) return;
    setExportando(true);
    const consulta = consultaExportacion({ seleccionadas, total: secciones.length, desde, hasta });
    const r = await descargar(`compartido/respaldo/exportar${consulta}`);
    setExportando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', 'Descarga lista. No se guarda ninguna copia en el servidor.');
    router.refresh();
  }

  return (
    <Seccion
      id="titulo-exportar"
      titulo="¿Qué quieres exportar?"
      descripcion="No se incluyen contraseñas, claves de acceso ni enlaces privados de grupos."
    >
      <div className="space-y-5">
        <fieldset>
          <legend className="sr-only">Paquete</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {PAQUETES.map((p) => (
              <li key={p.paquete}>
                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-control border border-border px-3 py-2.5 text-sm hover:border-border-strong has-checked:border-primary has-disabled:cursor-default">
                  <input
                    type="radio"
                    name="paquete"
                    checked={paquete === p.paquete}
                    disabled={!puede}
                    onChange={() => setPaquete(p.paquete)}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{p.etiqueta}</span>
                    <span className="block text-xs text-muted-foreground">
                      {p.detalle} {numero(registrosDe(p.paquete))} registros.
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        {puede ? (
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <Campo etiqueta="Desde (opcional)" type="date" max={hasta || hoy} value={desde} onChange={(e) => setDesde(e.target.value)} />
            <Campo etiqueta="Hasta (opcional)" type="date" min={desde || undefined} max={hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-danger-fg">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end border-t border-border pt-4">
          {puede ? (
            <Button onClick={() => void exportar()} disabled={exportando}>
              {exportando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              {exportando ? 'Preparando ZIP…' : 'Descargar datos'}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Tu cuenta puede ver qué incluye la descarga, pero no descargarla.</p>
          )}
        </div>
      </div>
    </Seccion>
  );
}
