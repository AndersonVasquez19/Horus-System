'use client';

import { Trash2, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { ConvocatoriaResumen } from '@/features/academico/tipos';
import { rutas } from '@/lib/panel/rutas';
import { admiteMatricular, hrefMatricular } from './matricular';

type DatosConvocatoria = Pick<ConvocatoriaResumen, 'identificador' | 'codigo' | 'nombre' | 'revision'>;

/** Eliminar necesita el permiso de cerrar (el mismo de cancelar): Laravel decide y vuelve a comprobarlo. */
export const usePuedeEliminarConvocatoria = () => usePuede('convocatorias.cerrar');

/**
 * Confirmación de «Eliminar convocatoria». Laravel rechaza (409) si tiene matrículas vigentes o personas en lista de espera
 * y el motivo se muestra en el diálogo; una revisión obsoleta (412) recarga la página. `volverAlListado` lleva al listado
 * al terminar (desde la ficha, que ya no existe); en el listado basta con recargar.
 */
export function DialogoEliminarConvocatoria({
  convocatoria: c,
  abierto,
  onCerrar,
  volverAlListado = false,
}: {
  convocatoria: DatosConvocatoria;
  abierto: boolean;
  onCerrar: () => void;
  volverAlListado?: boolean;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function eliminar() {
    setOcupado(true);
    setError(null);
    const r = await ejecutar<{ message: string }>(`academico/convocatorias/${c.identificador}`, 'DELETE', { _revision: c.revision });
    setOcupado(false);
    if (!r.ok) {
      setError(r.error.message);
      if (r.estado === 412) router.refresh();
      return;
    }
    onCerrar();
    mostrar('exito', r.datos.message);
    if (volverAlListado) router.push(rutas.convocatorias.listado());
    router.refresh();
  }

  return (
    <DialogoConfirmacion
      abierto={abierto}
      titulo={`¿Eliminar la convocatoria ${c.codigo}?`}
      texto={
        <>
          <strong>{c.nombre ?? c.codigo}</strong> dejará de aparecer en el panel y en la web. Solo se puede eliminar si no tiene matrículas vigentes ni
          personas en lista de espera; las matrículas ya anuladas conservan su historial.
        </>
      }
      confirmar="Eliminar"
      peligro
      cargando={ocupado}
      error={error}
      onConfirmar={() => void eliminar()}
      onCerrar={onCerrar}
    />
  );
}

/** Menú ⋯ de una fila del listado: navegar, copiar el código y (con permiso) eliminar. */
export function MenuFilaConvocatoria({ convocatoria: c, elementos }: { convocatoria: ConvocatoriaResumen; elementos: readonly ElementoMenuFila[] }) {
  const puede = usePuedeEliminarConvocatoria();
  const puedeMatricular = usePuede('matriculas.crear');
  const [confirmando, setConfirmando] = useState(false);

  const todos: ElementoMenuFila[] = [
    ...elementos,
    ...(puedeMatricular && admiteMatricular(c) ? [{ tipo: 'enlace' as const, etiqueta: 'Matricular', href: hrefMatricular(c), icono: UserPlus }] : []),
    ...(puede ? [{ tipo: 'accion' as const, etiqueta: 'Eliminar convocatoria', icono: Trash2, peligro: true, onClick: () => setConfirmando(true) }] : []),
  ];

  return (
    <>
      <MenuFila etiqueta={`Más acciones para convocatoria ${c.codigo}`} elementos={todos} />
      {confirmando ? <DialogoEliminarConvocatoria convocatoria={c} abierto onCerrar={() => setConfirmando(false)} /> : null}
    </>
  );
}
