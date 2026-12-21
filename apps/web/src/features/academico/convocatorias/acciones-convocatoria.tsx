'use client';

import { CheckCheck, CircleX, Copy, CopyPlus, DoorOpen, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo } from '@/components/shared/ui/dialogo';
import type { ConvocatoriaDetalle, EstadoConvocatoria } from '@/features/academico/tipos';
import { copiarAlPortapapeles } from '@/lib/panel/whatsapp-plantillas';
import { DialogoAbrirSiguiente } from './abrir-siguiente';
import { DialogoEliminarConvocatoria, usePuedeEliminarConvocatoria } from './eliminar-convocatoria';
import { FormularioConvocatoria, MODALIDADES_NUEVAS, type RespuestaConvocatoria } from './formulario-convocatoria';

type AccionVisible = 'abierta' | 'cerrada';

const ACCION_ESTADO: Record<AccionVisible, { texto: string; icono: LucideIcon }> = {
  abierta: { texto: 'Abrir inscripciones', icono: DoorOpen },
  cerrada: { texto: 'Cerrar convocatoria', icono: CheckCheck },
};

type Confirmable = 'cerrada' | 'cancelada';

/**
 * Acciones de la ficha de convocatoria: «Abrir inscripciones» (desde borrador), «Cerrar convocatoria» (desde abierta o
 * en curso, encadenando el paso técnico `en_curso` en el cliente para no exigir un botón «Iniciar»), «Editar» y
 * «Más acciones» (siguiente convocatoria, cronograma público, cancelar y eliminar).
 */
export function AccionesConvocatoria({ convocatoria: c, transiciones }: { convocatoria: ConvocatoriaDetalle; transiciones: readonly EstadoConvocatoria[] }) {
  const puedeEditar = usePuede('convocatorias.editar');
  const puedeCrear = usePuede('convocatorias.crear');
  const puedeCerrar = usePuede('convocatorias.cerrar');
  const puedeEliminar = usePuedeEliminarConvocatoria();
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [editando, setEditando] = useState(false);
  const [siguiente, setSiguiente] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [confirmar, setConfirmar] = useState<Confirmable | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [estadoEnCurso, setEstadoEnCurso] = useState<AccionVisible | null>(null);
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);

  const botones: AccionVisible[] = [];
  if (transiciones.includes('abierta') && puedeEditar) botones.push('abierta');
  if ((c.estado === 'abierta' || c.estado === 'en_curso') && puedeCerrar) botones.push('cerrada');
  const vigente = transiciones.length > 0;

  async function cambiarEstado(estado: EstadoConvocatoria) {
    setEstadoEnCurso(estado === 'abierta' || estado === 'cerrada' ? estado : null);
    setOcupado(true);
    setErrorConfirmacion(null);

    let revisionActual = c.revision;
    if (estado === 'cerrada' && c.estado === 'abierta') {
      const pasoIntermedio = await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${c.identificador}/estado`, 'POST', {
        estado: 'en_curso',
        _revision: revisionActual,
      });
      if (!pasoIntermedio.ok) {
        setOcupado(false);
        setEstadoEnCurso(null);
        setErrorConfirmacion(pasoIntermedio.error.message);
        if (pasoIntermedio.estado === 412) router.refresh();
        return;
      }
      revisionActual = pasoIntermedio.datos.data.revision;
    }

    const resultado = await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${c.identificador}/estado`, 'POST', {
      estado,
      _revision: revisionActual,
    });
    setOcupado(false);
    setEstadoEnCurso(null);
    if (!resultado.ok) {
      if (confirmar) setErrorConfirmacion(resultado.error.message);
      else mostrar('error', resultado.error.message);
      // La revisión quedó obsoleta (o cambió en el paso intermedio): se relee para usar la vigente.
      if (resultado.estado === 412 || (estado === 'cerrada' && c.estado === 'abierta')) router.refresh();
      return;
    }
    setConfirmar(null);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  const pedirConfirmacion = (estado: Confirmable) => {
    setErrorConfirmacion(null);
    setConfirmar(estado);
  };

  const masAcciones: ElementoMenuFila[] = [
    ...(puedeCrear && c.modalidad in MODALIDADES_NUEVAS ? [{ tipo: 'accion' as const, etiqueta: 'Abrir siguiente convocatoria', icono: CopyPlus, onClick: () => setSiguiente(true) }] : []),
    {
      tipo: 'accion',
      etiqueta: 'Copiar enlace del cronograma',
      icono: Copy,
      onClick: async () => {
        const ok = await copiarAlPortapapeles(`${window.location.origin}/edicion/${c.codigo}`);
        mostrar(ok ? 'exito' : 'error', ok ? 'Enlace público del cronograma copiado.' : 'No se pudo copiar.');
      },
    },
    ...(transiciones.includes('cancelada') && puedeCerrar
      ? [{ tipo: 'accion' as const, etiqueta: 'Cancelar convocatoria', icono: CircleX, peligro: true, onClick: () => pedirConfirmacion('cancelada') }]
      : []),
    ...(puedeEliminar ? [{ tipo: 'accion' as const, etiqueta: 'Eliminar convocatoria', icono: Trash2, peligro: true, onClick: () => setEliminando(true) }] : []),
  ];

  return (
    <>
      {botones.map((estado) => {
        const { texto, icono: Icono } = ACCION_ESTADO[estado];
        return (
          <Boton
            key={estado}
            variante="secundario"
            icono={<Icono aria-hidden="true" />}
            cargando={estadoEnCurso === estado}
            disabled={ocupado && estadoEnCurso !== estado}
            onClick={() => (estado === 'cerrada' ? pedirConfirmacion('cerrada') : void cambiarEstado(estado))}
          >
            {texto}
          </Boton>
        );
      })}
      {puedeEditar && vigente ? (
        <Boton variante="secundario" icono={<Pencil aria-hidden="true" />} onClick={() => setEditando(true)}>
          Editar
        </Boton>
      ) : null}
      <MenuFila etiqueta="Más acciones de la convocatoria" disparador={{ texto: 'Más acciones' }} elementos={masAcciones} />

      <Dialogo abierto={editando} lado="centro" ancho="xl" titulo="Editar convocatoria" descripcion={c.codigo} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        {editando ? (
          <FormularioConvocatoria
            convocatoria={c}
            onOcupado={setOcupado}
            onCancelar={() => setEditando(false)}
            onGuardado={(mensaje) => {
              setEditando(false);
              mostrar('exito', mensaje);
              router.refresh();
            }}
          />
        ) : null}
      </Dialogo>

      <Dialogo
        abierto={confirmar !== null}
        titulo={confirmar === 'cerrada' ? 'Cerrar convocatoria' : 'Cancelar convocatoria'}
        descripcion={c.codigo}
        onCerrar={() => setConfirmar(null)}
        bloqueado={ocupado}
        ancho="sm"
      >
        <div className="space-y-4">
          {errorConfirmacion ? <Alerta tipo="error">{errorConfirmacion}</Alerta> : null}
          <p className="text-sm text-foreground">
            {confirmar === 'cerrada'
              ? 'Cerrar es el final normal: ya no admite matrículas, no se puede editar ni reabrir, y se conservan sus matrículas y certificados.'
              : 'Cancelar es para una edición que no se dictará: ya no admite matrículas, no se puede editar ni reabrir.'}
          </p>
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setConfirmar(null)} disabled={ocupado}>
              Volver
            </Boton>
            <Boton variante="peligro" cargando={ocupado} onClick={() => confirmar !== null && void cambiarEstado(confirmar)}>
              {confirmar === 'cerrada' ? 'Cerrar convocatoria' : 'Cancelar convocatoria'}
            </Boton>
          </div>
        </div>
      </Dialogo>

      <DialogoAbrirSiguiente convocatoria={c} abierto={siguiente} onCerrar={() => setSiguiente(false)} />
      {eliminando ? <DialogoEliminarConvocatoria convocatoria={c} abierto onCerrar={() => setEliminando(false)} volverAlListado /> : null}
    </>
  );
}
