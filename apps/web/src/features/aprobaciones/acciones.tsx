'use client';

import { CircleCheck, CircleX, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import type { AprobacionFila } from '@/features/notificaciones/tipos';
import { esquemaAprobar, esquemaEdicionSolicitud, esquemaMotivoAprobacion, esquemaSolicitud, LIMITES_APROBACION as L, nulo } from './esquemas';
import { ETIQUETAS_TIPO_APROBACION } from './etiquetas';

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

/** «Nueva solicitud»: solo con `aprobaciones.gestionar`. El solicitante es siempre la sesión (lo fija Laravel). */
export function BotonNuevaAprobacion() {
  const puede = usePuede('aprobaciones.gestionar');
  const [abierto, setAbierto] = useState(false);
  if (!puede) return null;
  return (
    <>
      <Button onClick={() => setAbierto(true)}>
        <Plus aria-hidden="true" />
        Nueva solicitud
      </Button>
      {abierto ? <DialogoNuevaSolicitud onCerrar={() => setAbierto(false)} /> : null}
    </>
  );
}

function DialogoNuevaSolicitud({ onCerrar }: { onCerrar: () => void }) {
  const { ejecutar } = useOperacionPanel();
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaSolicitud,
    valores: { titulo: '', tipo: 'compra', descripcion: '', referencia: '' },
    onOcupado: setOcupado,
    enviar: (d) => ejecutar<Respuesta>('compartido/aprobaciones', 'POST', { titulo: d.titulo, tipo: d.tipo, descripcion: nulo(d.descripcion), referencia: nulo(d.referencia) }),
    onExito: useAlTerminar(onCerrar),
  });
  return (
    <Dialogo abierto lado="derecha" titulo="Nueva solicitud" descripcion="Se enviará a la autoridad competente según el tipo." onCerrar={onCerrar} bloqueado={ocupado}>
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <Campo etiqueta="Título" maxLength={L.titulo.max} required autoFocus {...f.registro('titulo')} error={f.error('titulo')} />
        <CampoSeleccion
          etiqueta="Tipo"
          opciones={ETIQUETAS_TIPO_APROBACION}
          ayuda="Compras las resuelve Gerencia; las operativas, Coordinación."
          {...f.registro('tipo')}
          error={f.error('tipo')}
        />
        <CampoArea etiqueta="Descripción (opcional)" maxLength={L.descripcion} rows={4} {...f.registro('descripcion')} error={f.error('descripcion')} />
        <Campo etiqueta="Referencia (opcional)" maxLength={L.referencia} ayuda="Por ejemplo MAT-12, EST-3, un DNI o el código de una convocatoria." {...f.registro('referencia')} error={f.error('referencia')} />
        <Pie onCancelar={onCerrar} guardando={f.guardando} texto="Registrar solicitud" />
      </form>
    </Dialogo>
  );
}

type Operacion = 'aprobar' | 'rechazar' | 'reabrir' | 'editar' | 'eliminar';

/**
 * Decisión y gestión de una solicitud. Solo se ofrece lo que Laravel aceptaría para esta persona (`puede_*`); aun así
 * Laravel lo vuelve a comprobar bajo bloqueo, y un 409 (ya resuelta por otra persona) se muestra y relee la lista.
 */
export function AccionesAprobacion({ fila }: { fila: AprobacionFila }) {
  const [abierta, setAbierta] = useState<Operacion | null>(null);
  const cerrar = () => setAbierta(null);
  const pendiente = fila.estado === 'pendiente';

  const menu: ElementoMenuFila[] = [
    ...(fila.puede_editar ? [{ tipo: 'accion' as const, etiqueta: 'Editar', icono: Pencil, onClick: () => setAbierta('editar') }] : []),
    ...(!pendiente && fila.puede_reabrir ? [{ tipo: 'accion' as const, etiqueta: 'Reabrir solicitud', icono: RotateCcw, onClick: () => setAbierta('reabrir') }] : []),
    ...(fila.referencia ? [{ tipo: 'copiar' as const, etiqueta: 'Copiar referencia', valor: fila.referencia, aviso: 'Referencia copiada.' }] : []),
    ...(fila.puede_eliminar ? [{ tipo: 'accion' as const, etiqueta: 'Eliminar', icono: Trash2, peligro: true, onClick: () => setAbierta('eliminar') }] : []),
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
      {abierta === 'editar' ? <DialogoEditar fila={fila} onCerrar={cerrar} /> : null}
      {abierta === 'eliminar' ? <ConfirmarEliminar fila={fila} onCerrar={cerrar} /> : null}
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

function DialogoEditar({ fila, onCerrar }: { fila: AprobacionFila; onCerrar: () => void }) {
  const operar = useOperarAprobacion(fila);
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaEdicionSolicitud,
    valores: { titulo: fila.titulo, descripcion: fila.descripcion ?? '', referencia: fila.referencia ?? '', comentario: fila.comentario ?? '' },
    onOcupado: setOcupado,
    enviar: (d) =>
      operar('', 'PUT', { titulo: d.titulo, tipo: fila.tipo, descripcion: nulo(d.descripcion), referencia: nulo(d.referencia), comentario: nulo(d.comentario) }),
    onExito: useAlTerminar(onCerrar),
  });
  return (
    <Dialogo abierto lado="derecha" titulo="Editar solicitud" descripcion="Solo se actualizan las solicitudes pendientes. El tipo no puede cambiarse." onCerrar={onCerrar} bloqueado={ocupado}>
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <Campo etiqueta="Título" maxLength={L.titulo.max} required autoFocus {...f.registro('titulo')} error={f.error('titulo')} />
        <CampoArea etiqueta="Descripción (opcional)" maxLength={L.descripcion} rows={4} {...f.registro('descripcion')} error={f.error('descripcion')} />
        <Campo etiqueta="Referencia (opcional)" maxLength={L.referencia} {...f.registro('referencia')} error={f.error('referencia')} />
        <CampoArea etiqueta="Comentario (opcional)" maxLength={L.comentario} rows={2} {...f.registro('comentario')} error={f.error('comentario')} />
        <Pie onCancelar={onCerrar} guardando={f.guardando} texto="Guardar cambios" />
      </form>
    </Dialogo>
  );
}

function ConfirmarEliminar({ fila, onCerrar }: { fila: AprobacionFila; onCerrar: () => void }) {
  const operar = useOperarAprobacion(fila);
  const terminar = useAlTerminar(onCerrar);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <DialogoConfirmacion
      abierto
      titulo="Eliminar solicitud"
      texto="¿Deseas eliminar esta solicitud pendiente? Quedará constancia en la auditoría."
      confirmar="Eliminar"
      peligro
      cargando={ocupado}
      error={error}
      onConfirmar={() => {
        setOcupado(true);
        setError(null);
        void operar('', 'DELETE').then((r) => {
          setOcupado(false);
          if (r.ok) terminar(r.datos);
          else setError(r.error.message);
        });
      }}
      onCerrar={onCerrar}
    />
  );
}
