'use client';

import { Copy, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import type { RolPanel } from '@/features/notificaciones/tipos';
import { etiqueta } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { FormularioRol } from './formulario';

/** «Nuevo rol» de la cabecera: abre el formulario en un diálogo. */
export function BotonNuevoRol({ permisos }: { permisos: readonly string[] }) {
  const puede = usePuede('roles.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Button onClick={() => setAbierto(true)}>
        <Plus aria-hidden="true" />
        Nuevo rol
      </Button>
      <Dialogo abierto={abierto} titulo="Crear rol" descripcion="Elige solo los permisos que ese perfil necesita." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioRol
          permisos={permisos}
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

type DialogoRol = 'editar' | 'duplicar' | 'eliminar';

/** Menú ⋯ de un rol. Solo los roles personalizados se eliminan (Laravel protege `admin` y los roles base). */
export function MenuRol({ rol, permisos }: { rol: RolPanel; permisos: readonly string[] }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEditar = usePuede('roles.editar');
  const puedeCrear = usePuede('roles.crear');
  const puedeUsuarios = usePuede('usuarios.ver');
  const puedeEliminar = usePuede('roles.eliminar') && rol.tipo === 'personalizado';
  const [abierto, setAbierto] = useState<DialogoRol | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nombre = etiqueta('rol', rol.nombre);

  const cerrar = () => {
    setAbierto(null);
    setError(null);
  };
  const guardado = (mensaje: string) => {
    setAbierto(null);
    mostrar('exito', mensaje);
    router.refresh();
  };

  async function eliminar() {
    setOcupado(true);
    setError(null);
    const r = await ejecutar<{ message: string }>(`compartido/roles/${rol.id}`, 'DELETE');
    setOcupado(false);
    if (!r.ok) {
      setError(r.error.errors ? (Object.values(r.error.errors)[0]?.[0] ?? r.error.message) : r.error.message);
      return;
    }
    guardado(r.datos.message);
  }

  const elementos: ElementoMenuFila[] = [
    ...(puedeEditar ? [{ tipo: 'accion' as const, etiqueta: 'Editar permisos', icono: Pencil, onClick: () => setAbierto('editar') }] : []),
    ...(puedeCrear ? [{ tipo: 'accion' as const, etiqueta: 'Duplicar', icono: Copy, onClick: () => setAbierto('duplicar') }] : []),
    ...(puedeUsuarios ? [{ tipo: 'enlace' as const, etiqueta: 'Ver sus usuarios', icono: Users, href: rutas.usuarios({ rol: rol.nombre }) }] : []),
    { tipo: 'copiar', etiqueta: 'Copiar nombre interno', valor: rol.nombre, aviso: `Nombre «${rol.nombre}» copiado.` },
    ...(puedeEliminar ? [{ tipo: 'accion' as const, etiqueta: 'Eliminar', icono: Trash2, peligro: true, onClick: () => setAbierto('eliminar') }] : []),
  ];

  return (
    <>
      <MenuFila etiqueta={`Más acciones para rol ${nombre}`} elementos={elementos} />

      <Dialogo abierto={abierto === 'editar'} titulo={`Editar rol «${nombre}»`} onCerrar={cerrar} bloqueado={ocupado}>
        <FormularioRol rol={rol} permisos={permisos} onOcupado={setOcupado} onCancelar={cerrar} onGuardado={guardado} />
      </Dialogo>
      <Dialogo
        abierto={abierto === 'duplicar'}
        titulo={`Duplicar rol «${nombre}»`}
        descripcion="Ajusta el nombre y los permisos para crear el nuevo perfil."
        onCerrar={cerrar}
        bloqueado={ocupado}
      >
        <FormularioRol inicial={{ nombre: `${rol.nombre}-copia`, permisos: rol.permisos }} permisos={permisos} onOcupado={setOcupado} onCancelar={cerrar} onGuardado={guardado} />
      </Dialogo>
      <DialogoConfirmacion
        abierto={abierto === 'eliminar'}
        titulo="Eliminar rol"
        texto={
          <>
            Se eliminará el rol <strong>{nombre}</strong>. Esta acción no se puede deshacer.
          </>
        }
        confirmar="Eliminar rol"
        peligro
        cargando={ocupado}
        error={error}
        onConfirmar={() => void eliminar()}
        onCerrar={cerrar}
      />
    </>
  );
}
