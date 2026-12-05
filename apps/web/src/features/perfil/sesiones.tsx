'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { CampoClave } from '@/components/shared/ui/campo';
import { Button } from '@/components/ui/button';
import type { SesionActiva } from '@/features/notificaciones/tipos';
import { plural } from '@/lib/panel/formato';
import { esquemaClaveActual } from './esquemas';
import { describirNavegador } from './navegador';

/** Sesión con la última actividad ya formateada en el servidor (evita diferencias de hidratación). */
export type SesionVista = SesionActiva & { ultima_local: string };

/**
 * Sesiones abiertas. Cerrar una o todas las demás exige la contraseña actual: una sesión desatendida no basta para
 * expulsar al titular de sus otros dispositivos. Laravel identifica cada sesión por una huella, nunca por su id real.
 */
export function SesionesPerfil({ sesiones, disponible }: { sesiones: readonly SesionVista[]; disponible: boolean }) {
  const [objetivo, setObjetivo] = useState<string | 'otras' | null>(null);
  const otras = sesiones.filter((s) => !s.actual).length;

  if (!disponible) {
    return (
      <Seccion id="titulo-sesiones" titulo="Sesiones activas">
        <p className="text-sm text-muted-foreground">El servidor no guarda las sesiones en la base de datos, así que no se pueden listar.</p>
      </Seccion>
    );
  }

  return (
    <Seccion
      id="titulo-sesiones"
      titulo="Sesiones activas"
      sinRelleno
      acciones={
        <Button variant="outline" size="sm" disabled={otras === 0 || objetivo !== null} onClick={() => setObjetivo('otras')}>
          Cerrar las demás sesiones
        </Button>
      }
    >
      {sesiones.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">No hay sesiones activas registradas.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {sesiones.map((s) => {
            const nombre = describirNavegador(s.navegador);
            return (
              <li key={s.identificador} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground" title={s.navegador ?? undefined}>
                    {nombre}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.ip ?? 'IP desconocida'} · última actividad <span className="tabular">{s.ultima_local}</span>
                  </p>
                </div>
                {s.actual ? (
                  <EtiquetaTono tono="exito" texto="Esta sesión" />
                ) : (
                  <Button variant="ghost" size="sm" aria-label={`Cerrar la sesión de ${nombre}`} disabled={objetivo !== null} onClick={() => setObjetivo(s.identificador)}>
                    Cerrar
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {objetivo !== null ? <ConfirmarCierre objetivo={objetivo} otras={otras} onCerrar={() => setObjetivo(null)} /> : null}
    </Seccion>
  );
}

function ConfirmarCierre({ objetivo, otras, onCerrar }: { objetivo: string; otras: number; onCerrar: () => void }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const destino = objetivo === 'otras' ? 'compartido/perfil/sesiones/cerrar-otras' : `compartido/perfil/sesiones/${objetivo}/cerrar`;
  const f = useFormularioPanel({
    esquema: esquemaClaveActual,
    valores: { current_password: '' },
    enviar: (d) => ejecutar<{ message?: string }>(destino, 'POST', d),
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r.message ?? 'Sesión cerrada.');
      router.refresh();
    },
  });

  return (
    <form onSubmit={f.enviar} noValidate aria-label="Confirmar cierre de sesión" className="space-y-3 border-t border-border bg-muted/50 p-5">
      <p className="text-sm text-foreground">
        {objetivo === 'otras' ? `Se cerrarán ${plural(otras, 'sesión', 'sesiones')} en otros dispositivos.` : 'Se cerrará esa sesión.'} Confirma con tu contraseña actual.
      </p>
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <CampoClave etiqueta="Contraseña actual" required autoComplete="current-password" autoFocus {...f.registro('current_password')} error={f.error('current_password')} />
      <div className="pie-acciones">
        <Button type="button" variant="outline" disabled={f.guardando} onClick={onCerrar}>
          Cancelar
        </Button>
        <Button type="submit" variant="destructive" disabled={f.guardando}>
          {f.guardando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {objetivo === 'otras' ? 'Cerrar sesiones' : 'Cerrar sesión'}
        </Button>
      </div>
    </form>
  );
}
