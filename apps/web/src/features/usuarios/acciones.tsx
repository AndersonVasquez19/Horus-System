'use client';

import { Ban, History, LogOut, Mail, Pencil, RotateCcw, Trash2, Unlock, UserPlus, UserX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import type { UsuarioPanel } from '@/features/notificaciones/tipos';
import { SUSPENSION_DIAS } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import { cuerpoSuspension, esquemaSuspension } from './esquemas';
import { FormularioUsuario } from './formulario';

const recurso = (id: number) => `compartido/usuarios/${id}`;

/** «Nuevo usuario» de la cabecera: abre el formulario de alta en un panel lateral. */
export function BotonNuevoUsuario({ roles }: { roles: readonly string[] }) {
  const puede = usePuede('usuarios.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Button onClick={() => setAbierto(true)}>
        <UserPlus aria-hidden="true" />
        Nuevo usuario
      </Button>
      <Dialogo
        abierto={abierto}
        lado="derecha"
        titulo="Registrar usuario"
        descripcion="La cuenta queda con el correo verificado y puede entrar de inmediato."
        onCerrar={() => setAbierto(false)}
        bloqueado={ocupado}
      >
        <FormularioUsuario
          roles={roles}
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

type Confirmacion = 'invitar' | 'cerrar-sesiones' | 'desactivar' | 'eliminar';

/** Textos de cada confirmación simple: la ruta de la operación sale de la clave. */
const CONFIRMACIONES: Record<Confirmacion, { titulo: string; confirmar: string; peligro?: boolean; texto: (u: UsuarioPanel) => ReactNode }> = {
  invitar: {
    titulo: 'Enviar enlace de acceso',
    confirmar: 'Enviar enlace',
    texto: (u) => (
      <>
        Se enviará un correo a <strong>{u.email}</strong> con un enlace para que <strong>{u.nombre}</strong> establezca su contraseña.
      </>
    ),
  },
  'cerrar-sesiones': {
    titulo: 'Cerrar sesiones de usuario',
    confirmar: 'Cerrar sesiones',
    texto: (u) => (
      <>
        Se cerrarán todas las sesiones web activas y se revocarán los tokens API de <strong>{u.nombre}</strong>.
      </>
    ),
  },
  desactivar: {
    titulo: 'Dar de baja lógica',
    confirmar: 'Dar de baja',
    peligro: true,
    texto: (u) => (
      <>
        Se desactivará la cuenta de <strong>{u.nombre}</strong> ({u.email}) y se cerrarán sus sesiones. Podrás restaurarla desde la pestaña «Dadas de baja».
      </>
    ),
  },
  eliminar: {
    titulo: 'Eliminar usuario',
    confirmar: 'Eliminar',
    peligro: true,
    texto: (u) => (
      <>
        Se eliminará permanentemente la cuenta de <strong>{u.nombre}</strong> ({u.email}). Esta acción no se puede deshacer.
      </>
    ),
  },
};

/**
 * Menú ⋯ de una fila de usuario. Laravel decide si la operación procede (último administrador, uno mismo…): aquí
 * solo se ofrece lo que los permisos permiten y se muestra su respuesta.
 */
export function MenuFilaUsuario({ usuario, roles }: { usuario: UsuarioPanel; roles: readonly string[] }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEditar = usePuede('usuarios.editar');
  const puedeEliminar = usePuede('usuarios.eliminar');
  const puedeAuditoria = usePuede('auditoria.ver');

  const [editando, setEditando] = useState(false);
  const [suspendiendo, setSuspendiendo] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Operación sin formulario. Lanzada desde el menú (sin diálogo), su error va a un aviso. */
  async function operar(ruta: string, metodo: 'POST' | 'DELETE' = 'POST', desdeMenu = false) {
    setOcupado(true);
    setError(null);
    const r = await ejecutar<{ message: string }>(ruta, metodo);
    setOcupado(false);
    if (!r.ok) {
      if (desdeMenu) mostrar('error', r.error.message);
      else setError(r.error.message);
      return;
    }
    setConfirmacion(null);
    mostrar('exito', r.datos.message);
    router.refresh();
  }

  function confirmar(clave: Confirmacion) {
    if (clave === 'eliminar') void operar(recurso(usuario.id), 'DELETE');
    else void operar(`${recurso(usuario.id)}/${clave}`);
  }

  const abrir = (clave: Confirmacion) => () => {
    setError(null);
    setConfirmacion(clave);
  };

  const actividad: ElementoMenuFila[] = puedeAuditoria ? [{ tipo: 'enlace', etiqueta: 'Ver actividad', icono: History, href: rutas.auditoria({ usuario: usuario.email }) }] : [];
  const copiar: ElementoMenuFila = { tipo: 'copiar', etiqueta: 'Copiar correo', valor: usuario.email, aviso: 'Correo copiado.' };

  const elementos: ElementoMenuFila[] = usuario.eliminado
    ? [
        ...(puedeEliminar ? [{ tipo: 'accion' as const, etiqueta: 'Restaurar cuenta', icono: RotateCcw, onClick: () => void operar(`${recurso(usuario.id)}/restaurar`, 'POST', true) }] : []),
        ...actividad,
        copiar,
      ]
    : [
        ...(puedeEditar ? [{ tipo: 'accion' as const, etiqueta: 'Editar', icono: Pencil, onClick: () => setEditando(true) }] : []),
        ...actividad,
        ...(puedeEditar && !usuario.suspendido ? [{ tipo: 'accion' as const, etiqueta: 'Enviar enlace de acceso', icono: Mail, onClick: abrir('invitar') }] : []),
        ...(puedeEditar ? [{ tipo: 'accion' as const, etiqueta: 'Cerrar sesiones activas', icono: LogOut, onClick: abrir('cerrar-sesiones') }] : []),
        ...(puedeEditar && usuario.suspendido
          ? [{ tipo: 'accion' as const, etiqueta: 'Reactivar cuenta', icono: Unlock, onClick: () => void operar(`${recurso(usuario.id)}/desbloquear`, 'POST', true) }]
          : []),
        copiar,
        ...(puedeEditar && !usuario.suspendido ? [{ tipo: 'accion' as const, etiqueta: 'Suspender cuenta', icono: Ban, peligro: true, onClick: () => setSuspendiendo(true) }] : []),
        ...(puedeEliminar
          ? [
              { tipo: 'accion' as const, etiqueta: 'Dar de baja', icono: UserX, peligro: true, onClick: abrir('desactivar') },
              { tipo: 'accion' as const, etiqueta: 'Eliminar usuario', icono: Trash2, peligro: true, onClick: abrir('eliminar') },
            ]
          : []),
      ];

  const actual = confirmacion ? CONFIRMACIONES[confirmacion] : null;

  return (
    <>
      <MenuFila etiqueta={`Más acciones para usuario ${usuario.email}`} elementos={elementos} cargando={ocupado && confirmacion === null} />

      <Dialogo abierto={editando} lado="derecha" titulo="Editar usuario" onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <FormularioUsuario
          usuario={usuario}
          roles={roles}
          onOcupado={setOcupado}
          onCancelar={() => setEditando(false)}
          onGuardado={(mensaje) => {
            setEditando(false);
            mostrar('exito', mensaje);
            router.refresh();
          }}
        />
      </Dialogo>

      {suspendiendo ? <DialogoSuspender usuario={usuario} onCerrar={() => setSuspendiendo(false)} /> : null}

      <DialogoConfirmacion
        abierto={actual !== null}
        titulo={actual?.titulo ?? ''}
        texto={actual?.texto(usuario) ?? null}
        confirmar={actual?.confirmar ?? ''}
        peligro={actual?.peligro}
        cargando={ocupado}
        error={error}
        onConfirmar={() => confirmacion && confirmar(confirmacion)}
        onCerrar={() => {
          setConfirmacion(null);
          setError(null);
        }}
      />
    </>
  );
}

function DialogoSuspender({ usuario, onCerrar }: { usuario: UsuarioPanel; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaSuspension,
    valores: { dias: '30', motivo: '' },
    onOcupado: setOcupado,
    enviar: (d) => ejecutar<{ message: string }>(`${recurso(usuario.id)}/suspender`, 'POST', cuerpoSuspension(d)),
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r.message);
      router.refresh();
    },
  });

  return (
    <Dialogo
      abierto
      titulo="Suspender cuenta"
      descripcion={`Se impedirá el acceso y se cerrarán todas las sesiones activas de ${usuario.nombre}.`}
      onCerrar={onCerrar}
      bloqueado={ocupado}
      ancho="sm"
    >
      <form noValidate onSubmit={f.enviar} className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <Campo
          etiqueta="Días de suspensión"
          type="text"
          inputMode="numeric"
          filtro="digitos"
          maxLength={4}
          ayuda={`Entre ${SUSPENSION_DIAS.min} y ${SUSPENSION_DIAS.max} días.`}
          required
          {...f.registro('dias')}
          error={f.error('dias')}
        />
        <Campo etiqueta="Motivo (opcional)" maxLength={255} {...f.registro('motivo')} error={f.error('motivo')} />
        <div className="pie-acciones">
          <Boton variante="secundario" type="button" onClick={onCerrar} disabled={f.guardando}>
            Cancelar
          </Boton>
          <Boton variante="peligro" type="submit" cargando={f.guardando}>
            Suspender cuenta
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
