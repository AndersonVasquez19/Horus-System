'use client';

import { Ban, History, LogOut, Mail, Pencil, RotateCcw, Trash2, Unlock, UserPlus, UserX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton, type TonoUi } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { BotonAccionFila, EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { UsuarioPanel } from '@/features/notificaciones/tipos';
import { FormularioUsuario } from './formulario-usuario';

/** Botón «Nuevo usuario» del listado: abre el formulario en un diálogo. */
export function BotonNuevoUsuario({ roles, tono }: { roles: readonly string[]; tono: TonoUi }) {
  const puede = usePuede('usuarios.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Boton tono={tono} icono={<UserPlus className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nuevo usuario
      </Boton>
      <Dialogo abierto={abierto} lado="derecha" titulo="Registrar usuario" descripcion="La cuenta queda con el correo verificado y puede entrar de inmediato." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioUsuario
          roles={roles}
          tono={tono}
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            router.refresh();
          }}
        />
      </Dialogo>
    </>
  );
}

/** Editar y eliminar un usuario desde su fila del listado. */
export function AccionesUsuario({ usuario, roles, tono }: { usuario: UsuarioPanel; roles: readonly string[]; tono: TonoUi }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEditar = usePuede('usuarios.editar');
  const puedeEliminar = usePuede('usuarios.eliminar');
  const puedeAuditoria = usePuede('auditoria.ver');
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [desactivando, setDesactivando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [suspendiendo, setSuspendiendo] = useState(false);
  const [cerrandoSesiones, setCerrandoSesiones] = useState(false);
  const [invitando, setInvitando] = useState(false);
  const [diasSuspension, setDiasSuspension] = useState('30');
  const [motivoSuspension, setMotivoSuspension] = useState('');
  const [error, setError] = useState<string | null>(null);

  /**
   * `avisarError`: para acciones lanzadas directo desde el menú, sin diálogo donde mostrar el error en línea;
   * sin él, un fallo no se vería en ninguna parte.
   */
  async function ejecutarAccion(ruta: string, metodo: 'POST' | 'DELETE' = 'POST', cuerpo?: Record<string, unknown>, avisarError = false) {
    setOcupado(true);
    setError(null);
    const resultado = await ejecutar<{ message: string }>(ruta, metodo, cuerpo);
    setOcupado(false);
    if (!resultado.ok) {
      setError(resultado.error.message);
      if (avisarError) mostrar('error', resultado.error.message);
      return false;
    }
    mostrar('exito', resultado.datos.message);
    router.refresh();
    return true;
  }

  async function eliminar() {
    if (await ejecutarAccion(`compartido/usuarios/${usuario.id}`, 'DELETE')) {
      setEliminando(false);
    }
  }

  return (
    <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
      {usuario.eliminado ? (
        <>
          {puedeAuditoria ? (
            <EnlaceAccionFila
              href={`/admin/${tono}/auditoria?usuario=${encodeURIComponent(usuario.email)}`}
              etiqueta="Actividad"
              icono={<History className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEliminar ? (
            <BotonAccionFila
              onClick={() => void ejecutarAccion(`compartido/usuarios/${usuario.id}/restaurar`, 'POST', undefined, true)}
              disabled={ocupado}
              etiqueta="Restaurar"
              tono="verde"
              icono={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
        </>
      ) : (
        <>
          {puedeAuditoria ? (
            <EnlaceAccionFila
              href={`/admin/${tono}/auditoria?usuario=${encodeURIComponent(usuario.email)}`}
              etiqueta="Actividad"
              icono={<History className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEditar ? (
            <BotonAccionFila
              onClick={() => setEditando(true)}
              etiqueta="Editar"
              tono="primario"
              icono={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEditar && !usuario.suspendido ? (
            <BotonAccionFila
              onClick={() => { setError(null); setInvitando(true); }}
              etiqueta="Enviar enlace de acceso"
              soloIcono
              icono={<Mail className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEditar ? (
            <BotonAccionFila
              onClick={() => { setError(null); setCerrandoSesiones(true); }}
              etiqueta="Cerrar sesiones activas"
              soloIcono
              icono={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEditar && usuario.suspendido ? (
            <BotonAccionFila
              onClick={() => void ejecutarAccion(`compartido/usuarios/${usuario.id}/desbloquear`, 'POST', undefined, true)}
              disabled={ocupado}
              etiqueta="Reactivar cuenta"
              tono="verde"
              soloIcono
              icono={<Unlock className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEditar && !usuario.suspendido ? (
            <BotonAccionFila
              onClick={() => { setError(null); setSuspendiendo(true); }}
              etiqueta="Suspender cuenta"
              tono="ambar"
              soloIcono
              icono={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEliminar ? (
            <BotonAccionFila
              onClick={() => { setError(null); setDesactivando(true); }}
              etiqueta="Dar de baja"
              tono="peligro"
              soloIcono
              icono={<UserX className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
          {puedeEliminar ? (
            <BotonAccionFila
              onClick={() => { setError(null); setEliminando(true); }}
              etiqueta="Eliminar usuario"
              tono="peligro"
              soloIcono
              icono={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
            />
          ) : null}
        </>
      )}

      <Dialogo abierto={editando} lado="derecha" titulo="Editar usuario" onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <FormularioUsuario
          usuario={usuario}
          roles={roles}
          tono={tono}
          onOcupado={setOcupado}
          onCancelar={() => setEditando(false)}
          onGuardado={(mensaje) => {
            setEditando(false);
            mostrar('exito', mensaje);
            router.refresh();
          }}
        />
      </Dialogo>
      <Dialogo
        abierto={suspendiendo}
        titulo="Suspender cuenta"
        descripcion={`Se impedirá el acceso y se cerrarán todas las sesiones activas de ${usuario.nombre}.`}
        onCerrar={() => { setSuspendiendo(false); setError(null); }}
        bloqueado={ocupado}
        ancho="sm"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const limpio = diasSuspension.trim();
            if (!/^\d+$/.test(limpio) || Number(limpio) < 1 || Number(limpio) > 3650) {
              setError('Indica un número entero de días entre 1 y 3650.');
              return;
            }
            const motivoLimpio = motivoSuspension.trim();
            if (motivoLimpio !== '' && /[<>]/.test(motivoLimpio)) {
              setError('El motivo no puede contener los caracteres < ni >.');
              return;
            }
            void ejecutarAccion(`compartido/usuarios/${usuario.id}/suspender`, 'POST', {
              dias: Number(limpio),
              ...(motivoLimpio !== '' ? { motivo: motivoLimpio } : {}),
            }).then((ok) => {
              if (ok) {
                setSuspendiendo(false);
                setMotivoSuspension('');
              }
            });
          }}
          className="space-y-4"
        >
          {error ? <Alerta tipo="error">{error}</Alerta> : null}
          <Campo tono={tono} etiqueta="Días de suspensión" type="text" inputMode="numeric" filtro="digitos" maxLength={4} value={diasSuspension} onChange={(e) => setDiasSuspension(e.target.value)} ayuda="Entre 1 y 3650 días." required />
          <Campo tono={tono} etiqueta="Motivo (opcional)" maxLength={255} value={motivoSuspension} onChange={(e) => setMotivoSuspension(e.target.value)} />
          <div className="pie-acciones">
            <Boton tono={tono} variante="secundario" type="button" onClick={() => setSuspendiendo(false)} disabled={ocupado}>Cancelar</Boton>
            <Boton tono={tono} variante="peligro" type="submit" cargando={ocupado}>Suspender cuenta</Boton>
          </div>
        </form>
      </Dialogo>
      <DialogoConfirmacion
        abierto={invitando}
        titulo="Enviar enlace de acceso"
        texto={<>Se enviará un correo a <strong>{usuario.email}</strong> con un enlace para que <strong>{usuario.nombre}</strong> establezca su contraseña.</>}
        confirmar="Enviar enlace"
        tono={tono}
        cargando={ocupado}
        error={error}
        onConfirmar={() => {
          void ejecutarAccion(`compartido/usuarios/${usuario.id}/invitar`).then((ok) => {
            if (ok) setInvitando(false);
          });
        }}
        onCerrar={() => { setInvitando(false); setError(null); }}
      />
      <DialogoConfirmacion
        abierto={cerrandoSesiones}
        titulo="Cerrar sesiones de usuario"
        texto={<>Se cerrarán todas las sesiones web activas y se revocarán los tokens API de <strong>{usuario.nombre}</strong>.</>}
        confirmar="Cerrar sesiones"
        tono={tono}
        cargando={ocupado}
        error={error}
        onConfirmar={() => {
          void ejecutarAccion(`compartido/usuarios/${usuario.id}/cerrar-sesiones`).then((ok) => {
            if (ok) setCerrandoSesiones(false);
          });
        }}
        onCerrar={() => { setCerrandoSesiones(false); setError(null); }}
      />
      <DialogoConfirmacion
        abierto={desactivando}
        titulo="Dar de baja lógica"
        texto={<>Se desactivará la cuenta de <strong>{usuario.nombre}</strong> ({usuario.email}) y se cerrarán sus sesiones. Podrás restaurarla desde la vista de dados de baja.</>}
        confirmar="Dar de baja"
        peligro
        tono={tono}
        cargando={ocupado}
        error={error}
        onConfirmar={() => {
          void ejecutarAccion(`compartido/usuarios/${usuario.id}/desactivar`).then((ok) => {
            if (ok) setDesactivando(false);
          });
        }}
        onCerrar={() => {
          setDesactivando(false);
          setError(null);
        }}
      />
      <DialogoConfirmacion
        abierto={eliminando}
        titulo="Eliminar usuario"
        texto={<>Se eliminará permanentemente la cuenta de <strong>{usuario.nombre}</strong> ({usuario.email}). Esta acción no se puede deshacer.</>}
        confirmar="Eliminar"
        peligro
        tono={tono}
        cargando={ocupado}
        error={error}
        onConfirmar={eliminar}
        onCerrar={() => {
          setEliminando(false);
          setError(null);
        }}
      />
    </div>
  );
}
