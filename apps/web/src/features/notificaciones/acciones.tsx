'use client';

import { Check, CheckCheck, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Button } from '@/components/ui/button';

/** Marca una notificación como leída. La lectura de una general es propia de quien la marca (lo decide Laravel). */
export function BotonMarcarLeida({ id, titulo }: { id: number; titulo: string }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  async function marcar() {
    setCargando(true);
    const r = await ejecutar(`compartido/notificaciones/${id}/leida`, 'POST');
    setCargando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    router.refresh();
  }

  return (
    <Button variant="ghost" size="sm" disabled={cargando} onClick={() => void marcar()} aria-label={`Marcar como leída: ${titulo}`} className="text-muted-foreground">
      {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
      Marcar como leída
    </Button>
  );
}

/** Enlace de una notificación: al abrirlo, si estaba sin leer, la marca como leída (sin esperar a la respuesta). */
export function EnlaceNotificacion({ id, href, texto, leida }: { id: number; href: string; texto: string; leida: boolean }) {
  const { ejecutar } = useOperacionPanel();
  return (
    <Link
      href={href}
      onClick={() => {
        if (!leida) void ejecutar(`compartido/notificaciones/${id}/leida`, 'POST');
      }}
      className="text-sm font-medium text-primary underline-offset-2 hover:underline"
    >
      {texto}
    </Link>
  );
}

/** Marca como leídas todas las pendientes del usuario; no afecta a lo que ven los demás. */
export function BotonMarcarTodas({ pendientes }: { pendientes: number }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  if (pendientes === 0) return null;

  async function marcar() {
    setCargando(true);
    const r = await ejecutar<{ message?: string }>('compartido/notificaciones/leidas', 'POST');
    setCargando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', r.datos.message ?? 'Notificaciones marcadas como leídas.');
    router.refresh();
  }

  return (
    <Button variant="outline" disabled={cargando} onClick={() => void marcar()}>
      {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCheck aria-hidden="true" />}
      Marcar todas como leídas
    </Button>
  );
}
