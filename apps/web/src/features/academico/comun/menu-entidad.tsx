'use client';

import { ArchiveRestore, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { DialogoConfirmacion } from '@/components/shared/ui/dialogo';

/**
 * Menú ⋯ de una fila de Cursos o Estudiantes. Las dos entidades comparten el mismo ciclo: editar (lee el detalle y
 * abre el formulario), retirar (archivar o eliminar, con confirmación) y restaurar. Lo propio de cada una (enlaces,
 * copiar, descargas) llega en `elementos`; los permisos los resuelve quien lo usa.
 */
export interface RetiroEntidad {
  /** «Archivar» o «Eliminar»: texto del ítem y del botón de confirmación. */
  verbo: string;
  icono?: LucideIcon;
  /** «¿Archivar el curso?» */
  pregunta: string;
  explicacion: ReactNode;
  preguntaRestaurar: string;
  explicacionRestaurar: ReactNode;
  puedeRetirar: boolean;
  puedeRestaurar: boolean;
}

interface MenuEntidadProps<D> {
  /** «Más acciones para estudiante 70000001». */
  etiqueta: string;
  /** Recurso de la API sin barra inicial: `academico/estudiantes/1`. */
  recurso: string;
  eliminado: boolean;
  /** Elementos propios de la entidad (ver ficha, matricular, copiar…). */
  elementos: readonly ElementoMenuFila[];
  /** Diálogo de edición con el detalle ya leído; sin él (o sin permiso) no hay «Editar». */
  edicion?: (detalle: D, cerrar: () => void) => ReactNode;
  retiro: RetiroEntidad;
}

type Confirmacion = 'retirar' | 'restaurar' | null;

export function MenuEntidad<D>({ etiqueta, recurso, eliminado, elementos, edicion, retiro }: MenuEntidadProps<D>) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [detalle, setDetalle] = useState<D | null>(null);
  const [cargando, setCargando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function abrirEdicion() {
    setCargando(true);
    const resultado = await ejecutar<{ data: D }>(recurso, 'GET');
    setCargando(false);
    if (!resultado.ok) return mostrar('error', resultado.error.message);
    setDetalle(resultado.datos.data);
  }

  async function confirmar() {
    if (confirmacion === null) return;
    setOcupado(true);
    setError(null);
    const resultado =
      confirmacion === 'retirar'
        ? await ejecutar<{ message: string }>(recurso, 'DELETE')
        : await ejecutar<{ message: string }>(`${recurso}/restaurar`, 'POST');
    setOcupado(false);
    if (!resultado.ok) return setError(resultado.error.message);
    setConfirmacion(null);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  const pedir = (tipo: Exclude<Confirmacion, null>) => {
    setError(null);
    setConfirmacion(tipo);
  };

  const todos: ElementoMenuFila[] = [
    ...(edicion && !eliminado ? [{ tipo: 'accion' as const, etiqueta: 'Editar', icono: Pencil, onClick: () => void abrirEdicion() }] : []),
    ...elementos,
    ...(eliminado && retiro.puedeRestaurar ? [{ tipo: 'accion' as const, etiqueta: 'Restaurar', icono: ArchiveRestore, onClick: () => pedir('restaurar') }] : []),
    ...(!eliminado && retiro.puedeRetirar
      ? [{ tipo: 'accion' as const, etiqueta: retiro.verbo, icono: retiro.icono ?? Trash2, peligro: true, onClick: () => pedir('retirar') }]
      : []),
  ];

  const restaurando = confirmacion === 'restaurar';

  return (
    <>
      <MenuFila etiqueta={etiqueta} elementos={todos} cargando={cargando} />
      {detalle !== null && edicion ? edicion(detalle, () => setDetalle(null)) : null}
      <DialogoConfirmacion
        abierto={confirmacion !== null}
        titulo={restaurando ? retiro.preguntaRestaurar : retiro.pregunta}
        texto={restaurando ? retiro.explicacionRestaurar : retiro.explicacion}
        confirmar={restaurando ? 'Restaurar' : retiro.verbo}
        peligro={!restaurando}
        cargando={ocupado}
        error={error}
        onConfirmar={confirmar}
        onCerrar={() => setConfirmacion(null)}
      />
    </>
  );
}
