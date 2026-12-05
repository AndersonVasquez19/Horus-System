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
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { hoyLima, numero } from '@/lib/panel/formato';
import { agrupar, consultaExportacion, errorExportacion, grupoDe, rangoRapido, type RangoRapido } from './exportacion';
import type { GrupoRespaldo, SeccionRespaldo } from './tipos';

const PAQUETES: readonly { etiqueta: string; grupo: GrupoRespaldo | 'todo' | 'nada' }[] = [
  { etiqueta: 'Todo', grupo: 'todo' },
  { etiqueta: 'Solo Académico', grupo: 'academico' },
  { etiqueta: 'Solo Finanzas', grupo: 'finanzas' },
  { etiqueta: 'Atención y control', grupo: 'atencion' },
  { etiqueta: 'Ninguna', grupo: 'nada' },
];

const RANGOS: readonly { etiqueta: string; tipo: RangoRapido }[] = [
  { etiqueta: 'Este mes', tipo: 'mes' },
  { etiqueta: 'Últimos 30 días', tipo: '30d' },
  { etiqueta: 'Este año', tipo: 'anio' },
  { etiqueta: 'Todo el histórico', tipo: 'todo' },
];

/**
 * ZIP de exportación administrativa: tablas agrupadas por área, con su conteo, y rango de fechas opcional. Descargar
 * exige `respaldo.exportar`; sin él se ve qué incluye la descarga pero no se puede pedir.
 */
export function ExportarDatos({ secciones }: { secciones: readonly SeccionRespaldo[] }) {
  const router = useRouter();
  const puede = usePuede('respaldo.exportar');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [seleccionadas, setSeleccionadas] = useState<string[]>(() => secciones.map((s) => s.clave));
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const hoy = hoyLima();

  const alternar = (clave: string) => setSeleccionadas((a) => (a.includes(clave) ? a.filter((c) => c !== clave) : [...a, clave]));
  const paquete = (grupo: (typeof PAQUETES)[number]['grupo']) =>
    setSeleccionadas(grupo === 'todo' ? secciones.map((s) => s.clave) : grupo === 'nada' ? [] : secciones.filter((s) => grupoDe(s) === grupo).map((s) => s.clave));
  const rango = (tipo: RangoRapido) => {
    const r = rangoRapido(tipo, hoy);
    setDesde(r.desde);
    setHasta(r.hasta);
  };

  async function exportar() {
    const problema = errorExportacion(seleccionadas, desde, hasta);
    setError(problema);
    if (problema) return;
    setExportando(true);
    const consulta = consultaExportacion({ seleccionadas, total: secciones.length, desde, hasta, listaObligatoria: !RECLAMACIONES_EN_PANEL });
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
      titulo="Secciones incluidas"
      descripcion="Elige un paquete o marca las tablas que necesitas. No se incluyen contraseñas, claves de acceso ni enlaces privados de grupos."
    >
      <div className="space-y-5">
        {puede ? (
          <div role="group" aria-label="Paquetes rápidos" className="flex flex-wrap gap-1.5">
            {PAQUETES.map((p) => (
              <Button key={p.grupo} type="button" variant="outline" size="sm" onClick={() => paquete(p.grupo)}>
                {p.etiqueta}
              </Button>
            ))}
          </div>
        ) : null}

        {agrupar(secciones).map((bloque) => (
          <fieldset key={bloque.grupo}>
            <legend className="mb-2 text-sm font-medium text-foreground">{bloque.etiqueta}</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {bloque.secciones.map((s) => (
                <li key={s.clave}>
                  <label className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-sm text-foreground hover:border-border-strong has-disabled:cursor-default">
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={seleccionadas.includes(s.clave)}
                        disabled={!puede}
                        onChange={() => alternar(s.clave)}
                        className="size-4 shrink-0 rounded-[4px] border-input"
                      />
                      <span className="truncate">{s.etiqueta}</span>
                    </span>
                    {typeof s.registros === 'number' ? (
                      <span className="shrink-0 text-xs text-muted-foreground tabular">
                        {numero(s.registros)}
                        <span className="sr-only"> registros</span>
                      </span>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}

        {puede ? (
          <div className="space-y-3 border-t border-border pt-4">
            <div role="group" aria-label="Rango rápido" className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm text-muted-foreground" aria-hidden="true">
                Rango rápido:
              </span>
              {RANGOS.map((r) => (
                <Button key={r.tipo} type="button" variant="outline" size="sm" onClick={() => rango(r.tipo)}>
                  {r.etiqueta}
                </Button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo etiqueta="Desde (opcional)" type="date" max={hasta || hoy} value={desde} onChange={(e) => setDesde(e.target.value)} />
              <Campo etiqueta="Hasta (opcional)" type="date" min={desde || undefined} max={hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </div>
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
              {exportando ? 'Preparando ZIP…' : `Descargar datos (${seleccionadas.length})`}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Tu cuenta puede ver qué incluye la descarga, pero no descargarla.</p>
          )}
        </div>
      </div>
    </Seccion>
  );
}
