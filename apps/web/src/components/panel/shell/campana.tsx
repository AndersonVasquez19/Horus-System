'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Check } from 'lucide-react';
import { useState } from 'react';
import type { Notificacion } from '@/features/notificaciones/tipos';
import { plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const TOPE_VISIBLE = 99;

interface CampanaProps {
  iniciales: readonly Notificacion[];
  /** `null`: no se pudo leer el conteo (la campana sigue funcionando como enlace a la bandeja). */
  pendientesIniciales: number | null;
}

/**
 * Campana de la barra superior: las últimas notificaciones sin leer, marcar como leída sin salir de la página y
 * enlace a la bandeja completa. El conteo llega del servidor; tras marcar se actualiza con lo que responde Laravel.
 */
export function Campana({ iniciales, pendientesIniciales }: CampanaProps) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [abierta, setAbierta] = useState(false);
  const [leidas, setLeidas] = useState<readonly number[]>([]);
  const [pendientesRemoto, setPendientesRemoto] = useState<number | null>(null);
  const [pendientesPrevios, setPendientesPrevios] = useState(pendientesIniciales);
  const [ocupadas, setOcupadas] = useState<readonly number[]>([]);

  // Un refresco del servidor trae datos nuevos: se descarta el estado local.
  if (pendientesIniciales !== pendientesPrevios) {
    setPendientesPrevios(pendientesIniciales);
    setPendientesRemoto(null);
    setLeidas([]);
  }

  const visibles = iniciales.filter((n) => !leidas.includes(n.id));
  const pendientes = pendientesRemoto ?? pendientesIniciales;

  async function marcarLeida(id: number) {
    if (ocupadas.includes(id)) return;
    setOcupadas((actuales) => [...actuales, id]);
    const resultado = await ejecutar<{ meta?: { pendientes?: number } }>(`compartido/notificaciones/${id}/leida`, 'POST');
    setOcupadas((actuales) => actuales.filter((x) => x !== id));
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    setLeidas((actuales) => (actuales.includes(id) ? actuales : [...actuales, id]));
    const restantes = resultado.datos.meta?.pendientes;
    if (typeof restantes === 'number') setPendientesRemoto(restantes);
    else if (pendientes !== null && pendientes > 0) setPendientesRemoto(pendientes - 1);
    router.refresh();
  }

  const etiqueta =
    pendientes === null ? 'Notificaciones' : pendientes === 0 ? 'Notificaciones, ninguna sin leer' : `Notificaciones, ${plural(pendientes, 'sin leer', 'sin leer')}`;

  return (
    <Popover open={abierta} onOpenChange={setAbierta}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={etiqueta}>
          <Bell aria-hidden="true" />
          {pendientes !== null && pendientes > 0 ? (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-micro leading-4 font-semibold text-primary-foreground tabular ring-2 ring-background"
            >
              {pendientes > TOPE_VISIBLE ? `${TOPE_VISIBLE}+` : pendientes}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0" aria-label="Notificaciones recientes">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground">Notificaciones</p>
          <Link href={rutas.notificaciones} onClick={() => setAbierta(false)} className="text-xs font-medium text-primary hover:underline">
            Ver todas
          </Link>
        </div>

        {visibles.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">No tienes notificaciones sin leer.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {visibles.map((n) => (
              <li key={n.id} className="flex gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-muted-foreground">
                    {n.tipo_etiqueta ?? 'Aviso'}
                    {n.fecha_local ? <span className="tabular">{` · ${n.fecha_local}`}</span> : null}
                  </p>
                  {n.vinculo ? (
                    <Link
                      href={n.vinculo}
                      onClick={() => {
                        setAbierta(false);
                        void marcarLeida(n.id);
                      }}
                      className="block text-sm font-medium text-foreground hover:text-primary"
                    >
                      {n.titulo}
                    </Link>
                  ) : (
                    <p className="text-sm font-medium text-foreground">{n.titulo}</p>
                  )}
                  {n.mensaje ? <p className="line-clamp-2 text-xs text-muted-foreground">{n.mensaje}</p> : null}
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void marcarLeida(n.id)}
                  disabled={ocupadas.includes(n.id)}
                  aria-label={`Marcar «${n.titulo}» como leída`}
                  className="-mt-1 -mr-1 shrink-0"
                >
                  <Check aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Mientras carga el conteo (o si falla): enlace simple a la bandeja. */
export function CampanaSinConteo() {
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link href={rutas.notificaciones} aria-label="Notificaciones">
        <Bell aria-hidden="true" />
      </Link>
    </Button>
  );
}
