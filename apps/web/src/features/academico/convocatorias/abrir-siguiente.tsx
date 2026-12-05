'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import { Dialogo } from '@/components/shared/ui/dialogo';
import type { ConvocatoriaDetalle } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { etiqueta, plural, sumarDias } from '@/lib/panel/formato';
import { CUPOS_MAXIMOS_CONVOCATORIA, FECHA_MAXIMA, FECHA_MINIMA } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { diasEntre, fechaCompleta, fechasSiguiente, validarSiguiente } from './esquemas';
import { opcional, type RespuestaConvocatoria } from './formulario-convocatoria';

/**
 * «Abrir siguiente convocatoria»: copia curso, modalidad y horario de la actual y propone fechas (una semana después
 * del fin, con la misma duración). El formulario se monta en cada apertura: siempre vuelve a proponer.
 */
export function DialogoAbrirSiguiente({ convocatoria: c, abierto, onCerrar }: { convocatoria: ConvocatoriaDetalle; abierto: boolean; onCerrar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  return (
    <Dialogo
      abierto={abierto}
      titulo="Abrir siguiente convocatoria"
      descripcion={`Copia el curso, la modalidad (${etiqueta('modalidad', c.modalidad).toLowerCase()}) y ${plural(c.horarios.length, 'bloque de horario', 'bloques de horario')}.`}
      onCerrar={onCerrar}
      bloqueado={ocupado}
      ancho="sm"
    >
      {abierto ? <FormularioSiguiente convocatoria={c} onOcupado={setOcupado} onCerrar={onCerrar} /> : null}
    </Dialogo>
  );
}

function FormularioSiguiente({ convocatoria: c, onOcupado, onCerrar }: { convocatoria: ConvocatoriaDetalle; onOcupado: (b: boolean) => void; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const propuestas = fechasSiguiente(c.fecha_inicio, c.fecha_fin);
  const duracion = Math.max(0, diasEntre(c.fecha_inicio, c.fecha_fin));
  const [nombre, setNombre] = useState(c.nombre_propio ?? '');
  const [inicio, setInicio] = useState(propuestas.inicio);
  const [fin, setFin] = useState(propuestas.fin);
  const [cupos, setCupos] = useState(String(c.cupos.maximos));
  const [abrir, setAbrir] = useState(true);
  const [ocupado, setOcupadoLocal] = useState(false);
  const setOcupado = (valor: boolean) => {
    setOcupadoLocal(valor);
    onOcupado(valor);
  };
  const [error, setError] = useState<ErrorPanel | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const errores = validarSiguiente({ nombre, fecha_inicio: inicio, fecha_fin: fin, cupos_maximos: cupos });
    if (errores) return setError({ message: 'Revisa los campos marcados.', code: 'validacion', errors: errores });
    setOcupado(true);
    setError(null);
    const r = await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${c.identificador}/siguiente`, 'POST', {
      fecha_inicio: inicio,
      fecha_fin: fin,
      nombre: opcional(nombre),
      cupos_maximos: cupos.trim() === '' ? null : Number(cupos.trim()),
      abrir,
    });
    setOcupado(false);
    if (!r.ok) return setError(r.error);
    onCerrar();
    mostrar('exito', r.datos.message);
    router.push(rutas.convocatorias.detalle(r.datos.data.identificador));
  }

  const err = (campo: string) => errorDeCampo(error, campo);

  return (
    <form noValidate onSubmit={(evento) => void enviar(evento)} className="space-y-4">
        {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
        {error?.code === 'validacion' ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}
        <Campo etiqueta="Nombre de la nueva convocatoria (opcional)" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={160} error={err('nombre')} />
        <p className="text-xs text-muted-foreground">Fechas propuestas: una semana después del fin de esta convocatoria, con la misma duración. Puedes cambiarlas.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etiqueta="Fecha de inicio"
            type="date"
            required
            min={FECHA_MINIMA}
            max={FECHA_MAXIMA}
            value={inicio}
            onChange={(e) => {
              const nuevo = e.target.value;
              // Al mover el inicio, el fin se desplaza para conservar la duración de la convocatoria original.
              if (fechaCompleta(nuevo)) setFin(sumarDias(nuevo, duracion));
              setInicio(nuevo);
            }}
            error={err('fecha_inicio')}
          />
          <Campo etiqueta="Fecha de fin" type="date" required min={inicio || FECHA_MINIMA} max={FECHA_MAXIMA} value={fin} onChange={(e) => setFin(e.target.value)} error={err('fecha_fin')} />
        </div>
        <Campo
          etiqueta="Cupos máximos"
          type="text"
          inputMode="numeric"
          filtro="digitos"
          maxLength={2}
          value={cupos}
          onChange={(e) => setCupos(e.target.value)}
          ayuda={`Entre 1 y ${CUPOS_MAXIMOS_CONVOCATORIA}.`}
          error={err('cupos_maximos')}
        />
        <Casilla etiqueta="Abrir inmediatamente para matrículas" checked={abrir} onChange={(e) => setAbrir(e.target.checked)} />
        <div className="pie-acciones">
          <Boton variante="secundario" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={ocupado}>
            Crear convocatoria
          </Boton>
        </div>
    </form>
  );
}
