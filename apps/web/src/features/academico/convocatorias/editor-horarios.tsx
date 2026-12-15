'use client';

import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import type { ConvocatoriaDetalle, HorarioConvocatoria } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { ETIQUETAS } from '@/lib/panel/formato';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { validarHorarios, type BloqueHorario } from './esquemas';
import type { RespuestaConvocatoria } from './formulario-convocatoria';

const aEditable = (h: HorarioConvocatoria): BloqueHorario => ({ dia_semana: String(h.dia_semana), hora_inicio: h.hora_inicio, hora_fin: h.hora_fin });
const nombreDia = (dia: number) => ETIQUETAS.diaSemana[String(dia) as keyof typeof ETIQUETAS.diaSemana];

/** Horario de la convocatoria. Al editar, todos los bloques se envían juntos (reemplazan a los anteriores) con la revisión. */
export function EditorHorarios({ convocatoria, editable }: { convocatoria: ConvocatoriaDetalle; editable: boolean }) {
  const puede = usePuede('convocatorias.editar') && editable;
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [editando, setEditando] = useState(false);
  const [bloques, setBloques] = useState<BloqueHorario[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<ErrorPanel | null>(null);

  const abrir = () => {
    setBloques(convocatoria.horarios.map(aEditable));
    setError(null);
    setEditando(true);
  };
  // Cualquier cambio en los bloques deja obsoleto el aviso anterior: se vuelve a validar al guardar.
  const editarBloques = (cambio: (actuales: BloqueHorario[]) => BloqueHorario[]) => {
    setError(null);
    setBloques(cambio);
  };
  const cambiar = (indice: number, campo: keyof BloqueHorario, valor: string) => editarBloques((actuales) => actuales.map((b, i) => (i === indice ? { ...b, [campo]: valor } : b)));

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const errores = validarHorarios(bloques);
    if (errores) return setError({ message: 'Revisa los bloques marcados.', code: 'validacion', errors: errores });
    setOcupado(true);
    setError(null);
    const horarios = bloques.map((b) => ({ dia_semana: Number(b.dia_semana), hora_inicio: b.hora_inicio, hora_fin: b.hora_fin }));
    const resultado = await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${convocatoria.identificador}/horarios`, 'PUT', { horarios, _revision: convocatoria.revision });
    setOcupado(false);
    if (!resultado.ok) {
      setError(resultado.error);
      // La revisión quedó obsoleta: se relee para que el siguiente intento use la vigente.
      if (resultado.estado === 412) router.refresh();
      return;
    }
    setEditando(false);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {convocatoria.horarios.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay horario.</p>
      ) : (
        <ul className="divide-y divide-border rounded-control border border-border" aria-label="Horario">
          {convocatoria.horarios.map((h, n) => (
            <li key={`${h.dia_semana}-${h.hora_inicio}-${n}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
              <span className="w-24 font-medium text-foreground">{nombreDia(h.dia_semana)}</span>
              <span className="text-foreground tabular">
                {h.hora_inicio} – {h.hora_fin}
              </span>
            </li>
          ))}
        </ul>
      )}
      {puede ? (
        <Boton variante="secundario" icono={<CalendarClock aria-hidden="true" />} onClick={abrir}>
          Editar horario
        </Boton>
      ) : null}

      <Dialogo abierto={editando} lado="centro" ancho="xl" titulo="Editar horario" descripcion={convocatoria.codigo} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <form onSubmit={(evento) => void guardar(evento)} noValidate className="space-y-4">
          {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
          {error?.code === 'validacion' ? <Alerta tipo="error">{Object.values(error.errors ?? {})[0]?.[0] ?? 'Revisa los bloques marcados.'}</Alerta> : null}
          {bloques.length === 0 ? <p className="text-sm text-muted-foreground">Sin bloques: al guardar se quitará el horario.</p> : null}
          {bloques.map((b, i) => (
            <fieldset key={i} className="grid gap-3 rounded-control border border-border p-3 sm:grid-cols-4">
              <legend className="px-1 text-xs font-semibold text-muted-foreground">Bloque {i + 1}</legend>
              <CampoSeleccion
                etiqueta="Día"
                value={b.dia_semana}
                onChange={(e) => cambiar(i, 'dia_semana', e.target.value)}
                error={errorDeCampo(error, `horarios.${i}.dia_semana`)}
                opciones={ETIQUETAS.diaSemana}
              />
              <Campo etiqueta="Desde" type="time" value={b.hora_inicio} onChange={(e) => cambiar(i, 'hora_inicio', e.target.value)} error={errorDeCampo(error, `horarios.${i}.hora_inicio`)} required />
              <Campo etiqueta="Hasta" type="time" value={b.hora_fin} onChange={(e) => cambiar(i, 'hora_fin', e.target.value)} error={errorDeCampo(error, `horarios.${i}.hora_fin`)} required />
              <div className="flex items-end">
                <Boton
                  variante="secundario"
                  className="w-full"
                  aria-label={`Quitar bloque ${i + 1}`}
                  icono={<Trash2 aria-hidden="true" />}
                  onClick={() => editarBloques((actuales) => actuales.filter((_, j) => j !== i))}
                >
                  Quitar
                </Boton>
              </div>
            </fieldset>
          ))}
          <Boton variante="secundario" icono={<Plus aria-hidden="true" />} onClick={() => editarBloques((actuales) => [...actuales, { dia_semana: '1', hora_inicio: '', hora_fin: '' }])}>
            Agregar bloque
          </Boton>
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setEditando(false)} disabled={ocupado}>
              Cancelar
            </Boton>
            <Boton type="submit" cargando={ocupado}>
              Guardar horario
            </Boton>
          </div>
        </form>
      </Dialogo>
    </div>
  );
}
