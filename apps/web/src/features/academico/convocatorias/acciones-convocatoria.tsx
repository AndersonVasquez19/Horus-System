'use client';

import { CheckCheck, CircleX, Copy, CopyPlus, DoorOpen, Pencil, Play, type LucideIcon } from 'lucide-react';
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
import { FormularioConvocatoria, MODALIDADES_NUEVAS, type RespuestaConvocatoria } from './formulario-convocatoria';

/** Botón de cada transición (secundario: la acción principal de la ficha es «Matricular»). Cancelar va a «Más acciones». */
const ACCION_ESTADO: Record<Exclude<EstadoConvocatoria, 'borrador' | 'cancelada'>, { texto: string; icono: LucideIcon }> = {
  abierta: { texto: 'Abrir inscripciones', icono: DoorOpen },
  en_curso: { texto: 'Iniciar', icono: Play },
  cerrada: { texto: 'Cerrar convocatoria', icono: CheckCheck },
};

type Confirmable = 'cerrada' | 'cancelada';

/**
 * Acciones de la ficha: la transición siguiente (botón principal), «Editar» y, en «Más acciones», abrir la siguiente
 * convocatoria, copiar el enlace del cronograma y cancelar. Cerrar y cancelar piden confirmación y `convocatorias.cerrar`.
 */
export function AccionesConvocatoria({ convocatoria: c, transiciones }: { convocatoria: ConvocatoriaDetalle; transiciones: readonly EstadoConvocatoria[] }) {
  const puedeEditar = usePuede('convocatorias.editar');
  const puedeCrear = usePuede('convocatorias.crear');
  const puedeCerrar = usePuede('convocatorias.cerrar');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [editando, setEditando] = useState(false);
  const [siguiente, setSiguiente] = useState(false);
  const [confirmar, setConfirmar] = useState<Confirmable | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [estadoEnCurso, setEstadoEnCurso] = useState<EstadoConvocatoria | null>(null);
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);

  const puedeTransicion = (estado: EstadoConvocatoria) => (estado === 'cerrada' || estado === 'cancelada' ? puedeCerrar : puedeEditar);
  const botones = transiciones.filter((e): e is keyof typeof ACCION_ESTADO => e in ACCION_ESTADO && puedeTransicion(e));
  const vigente = transiciones.length > 0;

  async function cambiarEstado(estado: EstadoConvocatoria) {
    setEstadoEnCurso(estado);
    setOcupado(true);
    setErrorConfirmacion(null);
    const resultado = await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${c.identificador}/estado`, 'POST', { estado, _revision: c.revision });
    setOcupado(false);
    setEstadoEnCurso(null);
    if (!resultado.ok) {
      if (confirmar) setErrorConfirmacion(resultado.error.message);
      else mostrar('error', resultado.error.message);
      // La revisión quedó obsoleta: se relee para que el siguiente intento use la vigente.
      if (resultado.estado === 412) router.refresh();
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
          <p className="text-sm text-foreground">Una convocatoria {confirmar === 'cerrada' ? 'cerrada' : 'cancelada'} ya no se puede editar ni reabrir.</p>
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
    </>
  );
}
