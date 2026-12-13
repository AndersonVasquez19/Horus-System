'use client';

import { Loader2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { TablaDatos, type ColumnaTabla, type OrdenTabla } from '@/components/panel/tabla-datos';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ReclamacionFila } from '@/features/notificaciones/tipos';
import { fecha, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { MenuFilaReclamacion } from './acciones';
import { semaforoPlazo } from './plazo';

interface Props {
  filas: readonly ReclamacionFila[];
  total: number;
  /** Hoy en Lima (AAAA-MM-DD), calculado en el servidor para el semáforo del plazo. */
  hoy: string;
  orden: OrdenTabla;
  responsables: readonly { id: number; name: string }[];
  pie: ReactNode;
}

const SIN_ASIGNAR = '__sin_asignar__';

/** Libro de reclamaciones con selección de casos abiertos para asignarles responsable en lote. */
export function TablaReclamaciones({ filas, total, hoy, orden, responsables, pie }: Props) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeGestionar = usePuede('reclamaciones.gestionar');

  const abiertos = filas.filter((f) => f.estado === 'abierto').map((f) => f.id);
  const seleccionable = puedeGestionar && abiertos.length > 0;
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [responsableId, setResponsableId] = useState(SIN_ASIGNAR);
  const [enviando, setEnviando] = useState(false);

  // Tras releer la página, solo cuentan las marcadas que siguen abiertas y visibles.
  const seleccion = marcadas.filter((id) => abiertos.includes(id));
  const todas = seleccion.length === abiertos.length && abiertos.length > 0;
  const alternar = (id: string) => setMarcadas((actual) => (actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]));

  async function asignar() {
    if (seleccion.length === 0 || enviando) return;
    setEnviando(true);
    const r = await ejecutar<{ message: string }>('compartido/reclamaciones/asignar-lote', 'POST', {
      identificadores: seleccion,
      responsable_id: responsableId === SIN_ASIGNAR ? null : Number(responsableId),
    });
    setEnviando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', r.datos.message);
    setMarcadas([]);
    router.refresh();
  }

  const columnas: ColumnaTabla<ReclamacionFila>[] = [
    {
      id: 'numero',
      cabecera: 'Hoja',
      orden: 'numero',
      principal: true,
      celda: (f) => (
        <div className="flex min-w-44 items-start gap-3">
          {seleccionable ? (
            f.estado === 'abierto' ? (
              <Checkbox
                aria-label={`Seleccionar ${f.numero}`}
                checked={seleccion.includes(f.id)}
                onCheckedChange={() => alternar(f.id)}
                className="mt-0.5"
              />
            ) : (
              <span className="size-4 shrink-0" aria-hidden="true" />
            )
          ) : null}
          <div className="min-w-0">
            <Link href={rutas.reclamaciones.detalle(f.id)} className="font-panel-mono font-medium whitespace-nowrap text-foreground hover:text-primary">
              {f.numero}
            </Link>
            <p className="mt-0.5 text-xs text-muted-foreground">{f.consumidor}</p>
          </div>
        </div>
      ),
    },
    { id: 'tipo', cabecera: 'Tipo', celda: (f) => <EtiquetaEstado dominio="reclamacionTipo" valor={f.tipo} /> },
    { id: 'estado', cabecera: 'Estado', celda: (f) => <EtiquetaEstado dominio="reclamacion" valor={f.estado} /> },
    {
      id: 'responsable',
      cabecera: 'Responsable',
      celda: (f) => (f.responsable ? <span className="text-foreground">{f.responsable}</span> : <span className="text-muted-foreground">Sin asignar</span>),
    },
    {
      id: 'recibida',
      cabecera: 'Recibida',
      orden: 'recibida',
      ocultarEnMovil: true,
      celda: (f) => <span className="whitespace-nowrap text-muted-foreground tabular">{f.recibida_local}</span>,
    },
    {
      id: 'limite',
      cabecera: 'Fecha límite',
      orden: 'limite',
      celda: (f) => {
        const semaforo = semaforoPlazo(f, hoy);
        return (
          <div className="space-y-1">
            <p className="whitespace-nowrap text-muted-foreground tabular">{fecha(f.fecha_limite)}</p>
            {semaforo ? <EtiquetaTono tono={semaforo.tono} texto={semaforo.texto} /> : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-3">
      {seleccionable ? (
        <Card className="flex-row flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <Checkbox checked={todas} onCheckedChange={() => setMarcadas(todas ? [] : abiertos)} />
            {seleccion.length > 0
              ? `${plural(seleccion.length, 'caso abierto seleccionado', 'casos abiertos seleccionados')}`
              : `Seleccionar los casos abiertos de esta página (${abiertos.length})`}
          </label>
          {seleccion.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <UserCheck className="size-4 text-muted-foreground" aria-hidden="true" />
              <Select value={responsableId} onValueChange={setResponsableId}>
                <SelectTrigger size="sm" aria-label="Responsable para la asignación en lote" className="min-w-44 bg-card">
                  <SelectValue placeholder="Sin asignar (retirar)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SIN_ASIGNAR}>Sin asignar (retirar)</SelectItem>
                  {responsables.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" disabled={enviando} onClick={() => void asignar()}>
                {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                Asignar responsable
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <TablaDatos
        titulo={`Reclamaciones (${total})`}
        columnas={columnas}
        filas={filas}
        clave={(f) => f.id}
        orden={orden}
        acciones={(f) => <MenuFilaReclamacion id={f.id} numero={f.numero} />}
        pie={pie}
        anchoMinimo="52rem"
      />
    </div>
  );
}
