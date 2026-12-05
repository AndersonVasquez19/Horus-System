'use client';

import { Check, CheckCheck, FileDown, Loader2, Printer, RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Casilla } from '@/components/shared/ui/casilla';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import { urlMailto, urlWhatsApp } from '@/lib/panel/contacto';
import { rutas } from '@/lib/panel/rutas';
import type { ErrorPanel } from '@/lib/panel/tipos';

/** Primer error de validación si lo hay (Laravel ya lo redacta sin datos personales). */
const mensajeDe = (error: ErrorPanel) => (error.errors ? Object.values(error.errors)[0]?.[0] : undefined) ?? error.message;

/** Menú ⋯ de una fila del libro: abrir el expediente, su hoja imprimible y copiar el número. */
export function MenuFilaReclamacion({ id, numero }: { id: string; numero: string }) {
  const elementos: ElementoMenuFila[] = [
    { tipo: 'enlace', etiqueta: 'Ver expediente', href: rutas.reclamaciones.detalle(id) },
    { tipo: 'enlace', etiqueta: 'Vista imprimible', icono: Printer, href: rutas.reclamaciones.hoja(id) },
    { tipo: 'copiar', etiqueta: 'Copiar n.º de hoja', valor: numero, aviso: `Hoja ${numero} copiada.` },
  ];
  return <MenuFila etiqueta={`Más acciones para reclamación ${numero}`} elementos={elementos} />;
}

/** Contacto auxiliar con la persona (no sustituye la respuesta formal): WhatsApp, correo y copiar datos. */
export function MenuContacto({ etiqueta, telefono, correo, mensaje, asunto }: { etiqueta: string; telefono: string | null; correo: string | null; mensaje: string; asunto: string }) {
  const whatsapp = urlWhatsApp(telefono, mensaje);
  const mailto = urlMailto(correo, asunto, mensaje);
  const elementos: ElementoMenuFila[] = [
    ...(whatsapp ? [{ tipo: 'enlace' as const, etiqueta: 'Escribir por WhatsApp', href: whatsapp, externo: true }] : []),
    ...(mailto ? [{ tipo: 'enlace' as const, etiqueta: 'Escribir un correo', href: mailto, externo: true }] : []),
    ...(telefono ? [{ tipo: 'copiar' as const, etiqueta: 'Copiar teléfono', valor: telefono, aviso: 'Teléfono copiado.' }] : []),
    ...(correo ? [{ tipo: 'copiar' as const, etiqueta: 'Copiar correo', valor: correo, aviso: 'Correo copiado.' }] : []),
  ];
  if (elementos.length === 0) return null;
  return <MenuFila etiqueta={etiqueta} elementos={elementos} disparador={{ texto: 'Contactar' }} />;
}

/** Descarga el PDF oficial de una hoja de reclamación. */
export function BotonDescargarPdfHoja({ expedienteId, numero }: { expedienteId: string; numero: string }) {
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  async function bajar() {
    if (cargando) return;
    setCargando(true);
    const r = await descargar(`compartido/reclamaciones/${expedienteId}/pdf`, 'GET');
    setCargando(false);
    if (!r.ok) mostrar('error', r.error.message);
  }

  return (
    <Button disabled={cargando} aria-label={`Descargar PDF ${numero}`} onClick={() => void bajar()}>
      {cargando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileDown aria-hidden="true" />}
      Descargar PDF
    </Button>
  );
}

/** Reintento de un envío por correo fallido (solo con `reclamaciones.gestionar`). */
export function BotonReintento({ expedienteId, envioId, correoActivo }: { expedienteId: string; envioId: number; correoActivo: boolean }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function reintentar() {
    if (correoActivo && !confirmar) {
      setError('Confirma que deseas enviar un correo real al consumidor.');
      return;
    }
    setEnviando(true);
    setError(null);
    const r = await ejecutar<{ message: string }>(`compartido/reclamaciones/${expedienteId}/gestion`, 'POST', {
      operacion: 'reintento',
      envio_id: envioId,
      ...(correoActivo ? { confirmar_envio: confirmar } : {}),
    });
    setEnviando(false);
    if (!r.ok) {
      setError(mensajeDe(r.error));
      return;
    }
    setAbierto(false);
    mostrar('exito', r.datos.message);
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setAbierto(true)}>
        <RotateCw aria-hidden="true" />
        Reintentar
      </Button>
      <Dialogo abierto={abierto} titulo="Reintentar el envío" onCerrar={() => setAbierto(false)} ancho="sm" bloqueado={enviando}>
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">Se reprogramará el envío con el mismo texto que se guardó.</p>
          {correoActivo ? <Casilla etiqueta="Confirmo que deseo enviar un correo real al consumidor." checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} /> : null}
          {error ? (
            <p role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-danger-fg">
              {error}
            </p>
          ) : null}
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setAbierto(false)} disabled={enviando}>
              Cancelar
            </Boton>
            <Boton onClick={() => void reintentar()} cargando={enviando}>
              Reintentar envío
            </Boton>
          </div>
        </div>
      </Dialogo>
    </>
  );
}

/** Marca mensajes de «Contáctanos» como atendidos: uno (`id`) o todos los nuevos visibles (`identificadores`). */
export function BotonAtender({ id, identificadores }: { id?: string; identificadores?: readonly string[] }) {
  const router = useRouter();
  const puede = usePuede('reclamaciones.gestionar');
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);
  const lote = identificadores !== undefined;

  if (!puede || (lote && identificadores.length === 0)) return null;

  async function atender() {
    setCargando(true);
    const r = lote
      ? await ejecutar<{ message: string }>('compartido/reclamaciones-mensajes/atender-lote', 'POST', { identificadores })
      : await ejecutar<{ message: string }>(`compartido/reclamaciones-mensajes/${id}/atender`, 'POST');
    setCargando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', r.datos.message);
    router.refresh();
  }

  const Icono = cargando ? Loader2 : lote ? CheckCheck : Check;
  return (
    <Button variant="outline" size={lote ? 'default' : 'sm'} disabled={cargando} onClick={() => void atender()}>
      <Icono className={cargando ? 'animate-spin' : undefined} aria-hidden="true" />
      {lote ? `Marcar visibles como atendidos (${identificadores.length})` : 'Marcar como atendido'}
    </Button>
  );
}
