'use client';

import { CircleCheck, CircleX, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import type { AprobacionFila } from '@/features/notificaciones/tipos';
import { esquemaAprobar, esquemaMotivoAprobacion, LIMITES_APROBACION as L } from './esquemas';

type Respuesta = { message: string };
const recurso = (id: number) => `compartido/aprobaciones/${id}`;

/** Tras guardar: cierra, avisa y relee la página. */
function useAlTerminar(cerrar: () => void) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  return (r: Respuesta) => {
    cerrar();
    mostrar('exito', r.message);
    router.refresh();
  };
}

function Pie({ onCancelar, guardando, texto, peligro = false }: { onCancelar: () => void; guardando: boolean; texto: string; peligro?: boolean }) {
  return (
    <div className="pie-acciones">
      <Boton variante="secundario" type="button" onClick={onCancelar} disabled={guardando}>
        Cancelar
      </Boton>
      <Boton variante={peligro ? 'peligro' : 'primario'} type="submit" cargando={guardando}>
        {texto}
      </Boton>
    </div>
  );
}

type Operacion = 'aprobar' | 'rechazar' | 'reabrir';

/**
 * Decisión sobre una solicitud (las solicitudes las crea el sistema: reversos de pago y reapertura de actas). Solo se ofrece lo que Laravel aceptaría para esta persona (`puede_*`); aun así
 * Laravel lo vuelve a comprobar bajo bloqueo, y un 409 (ya resuelta por otra persona) se muestra y relee la lista.
 */
export function AccionesAprobacion({ fila }: { fila: AprobacionFila }) {
  const [abierta, setAbierta] = useState<Operacion | null>(null);
  const cerrar = () => setAbierta(null);
  const pendiente = fila.estado === 'pendiente';

  const menu: ElementoMenuFila[] = [
    ...(!pendiente && fila.puede_reabrir ? [{ tipo: 'accion' as const, etiqueta: 'Reabrir solicitud', icono: RotateCcw, onClick: () => setAbierta('reabrir') }] : []),
    ...(fila.referencia ? [{ tipo: 'copiar' as const, etiqueta: 'Copiar referencia', valor: fila.referencia, aviso: 'Referencia copiada.' }] : []),
  ];

  return (
    <>
      {pendiente && fila.puede_resolver ? (
        <>
          <Button variant="outline" size="sm" onClick={() => setAbierta('rechazar')}>
            <CircleX aria-hidden="true" />
            Rechazar
          </Button>
          <Button size="sm" onClick={() => setAbierta('aprobar')}>
            <CircleCheck aria-hidden="true" />
            Aprobar
          </Button>
        </>
      ) : null}
      {menu.length > 0 ? <MenuFila etiqueta={`Más acciones para la solicitud ${fila.titulo}`} elementos={menu} /> : null}

      {abierta === 'aprobar' ? <DialogoAprobar fila={fila} onCerrar={cerrar} /> : null}
      {abierta === 'rechazar' || abierta === 'reabrir' ? <DialogoMotivo fila={fila} operacion={abierta} onCerrar={cerrar} /> : null}
    </>
  );
}

/** Envía una operación; un 409 significa que otra persona la resolvió antes: se relee la lista. */
function useOperarAprobacion(fila: AprobacionFila) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  return async (sufijo: string, metodo: 'POST' | 'PUT' | 'DELETE', cuerpo?: Record<string, string | null>) => {
    const r = await ejecutar<Respuesta>(`${recurso(fila.id)}${sufijo}`, metodo, cuerpo);
    if (!r.ok && r.estado === 409) router.refresh();
    return r;
  };
}

function DialogoAprobar({ fila, onCerrar }: { fila: AprobacionFila; onCerrar: () => void }) {
  const operar = useOperarAprobacion(fila);
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaAprobar,
    valores: { comentario: '' },
    onOcupado: setOcupado,
    enviar: (d) => operar('/aprobar', 'POST', d.comentario.trim() === '' ? {} : { comentario: d.comentario.trim() }),
    onExito: useAlTerminar(onCerrar),
  });
  return (
    <Dialogo abierto titulo="Aprobar solicitud" descripcion={fila.titulo} onCerrar={onCerrar} bloqueado={ocupado} ancho="sm">
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <p className="text-sm text-muted-foreground">La decisión quedará registrada en el historial de la solicitud.</p>
        <CampoArea etiqueta="Comentario (opcional)" rows={2} maxLength={L.comentarioDecision} autoFocus {...f.registro('comentario')} error={f.error('comentario')} />
        <Pie onCancelar={onCerrar} guardando={f.guardando} texto="Aprobar" />
      </form>
    </Dialogo>
  );
}

function DialogoMotivo({ fila, operacion, onCerrar }: { fila: AprobacionFila; operacion: 'rechazar' | 'reabrir'; onCerrar: () => void }) {
  const operar = useOperarAprobacion(fila);
  const [ocupado, setOcupado] = useState(false);
  const rechazar = operacion === 'rechazar';
  const f = useFormularioPanel({
    esquema: esquemaMotivoAprobacion,
    valores: { motivo: '' },
    onOcupado: setOcupado,
    enviar: (d) => operar(`/${operacion}`, 'POST', { motivo: d.motivo.trim() }),
    onExito: useAlTerminar(onCerrar),
  });
  return (
    <Dialogo abierto titulo={rechazar ? 'Rechazar solicitud' : 'Reabrir solicitud'} descripcion={fila.titulo} onCerrar={onCerrar} bloqueado={ocupado} ancho="sm">
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <CampoArea
          etiqueta={rechazar ? 'Motivo del rechazo' : 'Motivo de la reapertura'}
          rows={3}
          maxLength={L.motivo.max}
          required
          autoFocus
          ayuda={rechazar ? 'El solicitante lo verá.' : 'La decisión anterior se conserva en el historial.'}
          {...f.registro('motivo')}
          error={f.error('motivo')}
        />
        <Pie onCancelar={onCerrar} guardando={f.guardando} texto={rechazar ? 'Rechazar' : 'Reabrir'} peligro={rechazar} />
      </form>
    </Dialogo>
  );
}
