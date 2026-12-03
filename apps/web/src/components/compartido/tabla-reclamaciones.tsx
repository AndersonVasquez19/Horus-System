'use client';

import Link from 'next/link';
import { Eye, Printer, UserCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { BotonCopiarDato, EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton, type TonoUi } from '@/components/shared/ui/boton';
import { Insignia, type ColorInsignia } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { ReclamacionFila } from '@/features/notificaciones/tipos';
import { fecha } from '@/lib/panel/formato';

const ESTADOS_TABLA: Record<string, { texto: string; color: ColorInsignia }> = {
  abierto: { texto: 'Abierto', color: 'ambar' },
  respondido: { texto: 'Respondido', color: 'verde' },
  concluido_por_acuerdo: { texto: 'Concluido por acuerdo', color: 'azul' },
};

function diasCalendario(desdeIso: string, hastaIso: string): number {
  const [a1, m1, d1] = desdeIso.split('-').map(Number);
  const [a2, m2, d2] = hastaIso.split('-').map(Number);
  if (!a1 || !m1 || !d1 || !a2 || !m2 || !d2) return 0;
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

function semaforoPlazo(fila: ReclamacionFila, hoy: string): { texto: string; color: ColorInsignia } | null {
  if (fila.estado !== 'abierto') return null;
  if (fila.plazo_suspendido) return { texto: 'Plazo suspendido', color: 'ambar' };
  const dias = diasCalendario(hoy, fila.fecha_limite);
  if (dias < 0) return { texto: `Vencida hace ${Math.abs(dias)} d`, color: 'rojo' };
  if (dias === 0) return { texto: 'Vence hoy', color: 'rojo' };
  if (dias <= 3) return { texto: `Vence en ${dias} d`, color: 'ambar' };
  return { texto: `${dias} d restantes`, color: 'verde' };
}

interface TablaReclamacionesProps {
  filas: ReclamacionFila[];
  total: number;
  hoy: string;
  ruta: string;
  tono: TonoUi;
  sort: string;
  parametrosOrden: Record<string, string>;
  responsables: { id: number; name: string }[];
  pie: ReactNode;
}

/** Tabla de reclamaciones con selección en lote integrada y columna de responsable. */
export function TablaReclamaciones({
  filas,
  total,
  hoy,
  ruta,
  tono,
  sort,
  parametrosOrden,
  responsables,
  pie,
}: TablaReclamacionesProps) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeGestionar = usePuede('reclamaciones.gestionar');

  const abiertos = filas.filter((f) => f.estado === 'abierto');
  const [seleccionadas, setSeleccionadas] = useState<string[]>([]);
  const [responsableId, setResponsableId] = useState('');
  const [enviando, setEnviando] = useState(false);

  const idsVisiblesAbiertos = abiertos.map((f) => f.id);
  const seleccionValidada = seleccionadas.filter((id) => idsVisiblesAbiertos.includes(id));
  const todasMarcadas = idsVisiblesAbiertos.length > 0 && seleccionValidada.length === idsVisiblesAbiertos.length;

  const alternar = (id: string) =>
    setSeleccionadas((actual) => (actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]));

  const alternarTodas = () =>
    setSeleccionadas(todasMarcadas ? [] : idsVisiblesAbiertos);

  async function aplicarLote() {
    if (seleccionValidada.length === 0 || enviando) return;
    setEnviando(true);
    const r = await ejecutar<{ message: string }>('compartido/reclamaciones/asignar-lote', 'POST', {
      identificadores: seleccionValidada,
      responsable_id: responsableId === '' ? null : Number(responsableId),
    });
    setEnviando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', r.datos.message);
    setSeleccionadas([]);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {puedeGestionar && abiertos.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-panel-border bg-panel-surface px-4 py-2.5 text-xs shadow-sm">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-panel-text">
            <input
              type="checkbox"
              checked={todasMarcadas}
              onChange={alternarTodas}
              className="h-4 w-4 rounded border-panel-border accent-academico-700"
            />
            <span>
              {seleccionValidada.length > 0
                ? `${seleccionValidada.length} ${seleccionValidada.length === 1 ? 'caso abierto seleccionado' : 'casos abiertos seleccionados'}`
                : `Seleccionar casos abiertos de esta página (${abiertos.length})`}
            </span>
          </label>
          {seleccionValidada.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <UserCheck className="h-4 w-4 text-academico-700" aria-hidden="true" />
              <select
                aria-label="Responsable para asignación en lote"
                value={responsableId}
                onChange={(e) => setResponsableId(e.target.value)}
                className="rounded-lg border border-panel-border bg-panel-surface px-3 py-1.5 text-xs text-panel-text outline-none focus:border-academico-700"
              >
                <option value="">Sin asignar (retirar)</option>
                {responsables.map((u) => (
                  <option key={u.id} value={String(u.id)}>{u.name}</option>
                ))}
              </select>
              <Boton tono={tono} type="button" cargando={enviando} onClick={() => void aplicarLote()} className="px-3 py-1.5 text-xs">
                Asignar responsable
              </Boton>
            </div>
          ) : null}
        </div>
      ) : null}

      <Tabla
        accionesFijas
        titulo={`Reclamaciones (${total})`}
        columnas={[
          ...(puedeGestionar && abiertos.length > 0 ? [{ texto: 'Selección', oculta: true }] : []),
          { texto: 'N.º', orden: 'numero' },
          'Consumidor',
          'Tipo',
          'Estado',
          'Responsable',
          { texto: 'Recibida (Lima)', orden: 'recibida' },
          { texto: 'Fecha límite', orden: 'limite' },
          { texto: 'Acciones', oculta: true, derecha: true },
        ]}
        ordenActual={sort || '-recibida'}
        rutaOrden={ruta}
        parametrosOrden={parametrosOrden}
        pie={pie}
      >
        {filas.map((fila) => {
          const estado = ESTADOS_TABLA[fila.estado] ?? { texto: fila.estado, color: 'gris' as const };
          const semaforo = semaforoPlazo(fila, hoy);
          const abierta = fila.estado === 'abierto';
          const marcada = seleccionValidada.includes(fila.id);
          return (
            <tr key={fila.id} className={marcada ? 'bg-academico-50/40' : undefined}>
              {puedeGestionar && abiertos.length > 0 ? (
                <td className="px-4 py-3">
                  {abierta ? (
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${fila.numero}`}
                      checked={marcada}
                      onChange={() => alternar(fila.id)}
                      className="h-4 w-4 rounded border-panel-border accent-academico-700"
                    />
                  ) : (
                    <span className="text-xs text-panel-muted">—</span>
                  )}
                </td>
              ) : null}
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                <div className="inline-flex items-center gap-1.5">
                  <Link href={`${ruta}/${fila.id}`} className="font-semibold text-panel-text hover:underline">{fila.numero}</Link>
                  <BotonCopiarDato valor={fila.numero} etiqueta={`Copiar expediente ${fila.numero}`} />
                </div>
              </td>
              <td className="px-4 py-3 font-medium text-panel-text">{fila.consumidor}</td>
              <td className="px-4 py-3"><Insignia color={fila.tipo === 'reclamo' ? 'azul' : 'gris'}>{fila.tipo === 'reclamo' ? 'Reclamo' : 'Queja'}</Insignia></td>
              <td className="px-4 py-3"><Insignia color={estado.color}>{estado.texto}</Insignia></td>
              <td className="px-4 py-3 text-xs text-panel-text">
                {fila.responsable ? fila.responsable : <span className="text-panel-muted">Sin asignar</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fila.recibida_local}</td>
              <td className="whitespace-nowrap px-4 py-3 text-panel-muted">
                <span>{fecha(fila.fecha_limite)}</span>
                {semaforo ? (
                  <div className="mt-1">
                    <Insignia color={semaforo.color}>{semaforo.texto}</Insignia>
                  </div>
                ) : null}
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <EnlaceAccionFila href={`${ruta}/${fila.id}`} etiqueta="Ver" tono="primario" icono={<Eye className="h-3.5 w-3.5" aria-hidden="true" />} />
                  <EnlaceAccionFila href={`${ruta}/${fila.id}/hoja`} etiqueta="Hoja" icono={<Printer className="h-3.5 w-3.5" aria-hidden="true" />} />
                </div>
              </td>
            </tr>
          );
        })}
      </Tabla>
    </div>
  );
}
