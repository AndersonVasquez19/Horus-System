'use client';

import { CalendarClock, CircleX, Copy, CopyPlus, Pencil, Play, Plus, Trash2, DoorOpen, CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type FormEvent } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { SelectorRemoto, type OpcionRemota } from '@/components/shared/ui/selector-remoto';
import type { ConvocatoriaDetalle, CursoResumen, EstadoConvocatoria, HorarioConvocatoria } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { ETIQUETAS, hoyLima, sumarDias } from '@/lib/panel/formato';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { esFechaCalendarioValida, esTextoSeguro } from '@/lib/panel/validacion';
import { copiarAlPortapapeles } from '@/lib/panel/whatsapp-plantillas';

const LISTADO = '/admin/academico/convocatorias';
type Respuesta = { message: string; data: ConvocatoriaDetalle };

interface CursoOpcion {
  id: number;
  codigo: string;
  nombre: string;
  /** Con modalidad y cupos, el formulario los propone al elegir el curso. */
  modalidad?: string;
  cupos_maximos?: number;
}

/** Las ediciones nuevas solo son presenciales o virtuales (Convocatoria::MODALIDADES_NUEVAS en Laravel). */
const MODALIDADES_NUEVAS: Record<string, string> = { presencial: ETIQUETAS.modalidad.presencial, virtual: ETIQUETAS.modalidad.virtual };
const MAX_CUPOS_EDICION = 10;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const FECHA = /^(\d{4})-(\d{2})-\d{2}$/;

/** Días entre dos fechas AAAA-MM-DD (fin − inicio). */
function diasEntre(inicio: string, fin: string): number {
  const aUtc = (iso: string) => {
    const [anio, mes, dia] = iso.split('-').map(Number);
    return Date.UTC(anio, mes - 1, dia);
  };
  return Math.round((aUtc(fin) - aUtc(inicio)) / 86_400_000);
}

/**
 * Fechas propuestas para la siguiente convocatoria: empieza una semana después de que termine la actual (o mañana, si eso ya
 * pasó) y dura lo mismo.
 */
function fechasSiguiente(inicio: string, fin: string): { inicio: string; fin: string } {
  const duracion = Math.max(0, diasEntre(inicio, fin));
  const manana = sumarDias(hoyLima(), 1);
  const propuesto = sumarDias(fin, 7);
  const nuevoInicio = propuesto > manana ? propuesto : manana;
  return { inicio: nuevoInicio, fin: sumarDias(nuevoInicio, duracion) };
}

/** Nombre sugerido «Curso · mes año» a partir de la fecha de inicio (AAAA-MM-DD). */
function nombreSugerido(curso: CursoOpcion | null, inicio: string): string {
  if (!curso) return '';
  const coincide = FECHA.exec(inicio);
  if (!coincide) return curso.nombre;
  const mes = MESES[Number(coincide[2]) - 1];
  return mes ? `${curso.nombre} · ${mes} ${coincide[1]}`.slice(0, 160) : curso.nombre;
}

const opcional = (texto: string) => (texto.trim() === '' ? null : texto.trim());

interface DatosConvocatoria {
  nombre: string;
  modalidad: string;
  fecha_inicio: string;
  fecha_fin: string;
  cupos_maximos: string;
}

function FormularioConvocatoria({ convocatoria, cursoInicial, onGuardado, onCancelar, onOcupado }: {
  convocatoria?: ConvocatoriaDetalle;
  cursoInicial?: CursoOpcion;
  onGuardado: (mensaje: string, identificador: string) => void;
  onCancelar: () => void;
  onOcupado: (ocupado: boolean) => void;
}) {
  const { ejecutar } = useOperacionPanel();
  const [datos, setDatos] = useState<DatosConvocatoria>({
    nombre: convocatoria?.nombre_propio ?? '',
    modalidad: convocatoria?.modalidad ?? 'presencial',
    fecha_inicio: convocatoria?.fecha_inicio ?? '',
    fecha_fin: convocatoria?.fecha_fin ?? '',
    cupos_maximos: convocatoria ? String(convocatoria.cupos.maximos) : String(MAX_CUPOS_EDICION),
  });
  const [cursoElegido, setCursoElegido] = useState<CursoOpcion | null>(cursoInicial ?? null);
  const [cursosVistos, setCursosVistos] = useState<Record<number, CursoOpcion>>({});
  const [errorFechas, setErrorFechas] = useState<string | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [guardando, setGuardando] = useState(false);
  const curso = cursoElegido ? String(cursoElegido.id) : '';
  const cambiar = (campo: keyof DatosConvocatoria) => (evento: { target: { value: string } }) => {
    setDatos((actuales) => ({ ...actuales, [campo]: evento.target.value }));
    if (campo === 'fecha_inicio' || campo === 'fecha_fin') setErrorFechas(null);
  };

  const buscarCursos = useCallback(
    async (texto: string): Promise<OpcionRemota[] | null> => {
      const consulta = new URLSearchParams({ busqueda: texto.trim(), estado: 'activo' }).toString();
      const resultado = await ejecutar<{ data: CursoResumen[] }>(`academico/cursos?${consulta}`);
      if (!resultado.ok) return null;
      setCursosVistos((previos) => ({
        ...previos,
        ...Object.fromEntries(resultado.datos.data.map((c) => [c.id, { id: c.id, codigo: c.codigo, nombre: c.nombre, modalidad: c.modalidad, cupos_maximos: c.cupos_maximos }])),
      }));
      return resultado.datos.data.map((c) => ({ id: c.id, texto: `${c.codigo} · ${c.nombre}` }));
    },
    [ejecutar],
  );

  /** Al elegir el curso se propone su modalidad (si es presencial o virtual), sin pisar lo ya escrito. */
  function elegirCurso(opcion: OpcionRemota | null) {
    const elegido = opcion ? (cursosVistos[opcion.id] ?? { id: opcion.id, codigo: '', nombre: opcion.texto }) : null;
    setCursoElegido(elegido);
    if (!elegido) return;
    setDatos((actuales) => ({
      ...actuales,
      modalidad: elegido.modalidad && elegido.modalidad in MODALIDADES_NUEVAS ? elegido.modalidad : actuales.modalidad,
    }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const errores: Record<string, string[]> = {};
    if (!convocatoria && curso === '') errores.curso_id = ['Selecciona un curso.'];
    if (datos.nombre.trim() !== '' && !esTextoSeguro(datos.nombre)) errores.nombre = ['El nombre contiene caracteres no permitidos.'];
    const cuposLimpios = datos.cupos_maximos.trim();
    if (!/^\d+$/.test(cuposLimpios) || Number(cuposLimpios) < 1 || Number(cuposLimpios) > MAX_CUPOS_EDICION) {
      errores.cupos_maximos = [`Indica un número entero entre 1 y ${MAX_CUPOS_EDICION}.`];
    }
    if (!esFechaCalendarioValida(datos.fecha_inicio) || datos.fecha_inicio < '2020-01-01' || datos.fecha_inicio > '2035-12-31') {
      errores.fecha_inicio = ['Indica una fecha de inicio válida entre 2020 y 2035.'];
    }
    if (!esFechaCalendarioValida(datos.fecha_fin) || datos.fecha_fin < '2020-01-01' || datos.fecha_fin > '2035-12-31') {
      errores.fecha_fin = ['Indica una fecha de fin válida entre 2020 y 2035.'];
    } else if (datos.fecha_inicio !== '' && datos.fecha_fin < datos.fecha_inicio) {
      errores.fecha_fin = ['La fecha de fin debe ser igual o posterior al inicio.'];
    }
    if (Object.keys(errores).length > 0) {
      setErrorFechas(null);
      setError({ message: 'Revisa los campos marcados.', code: 'validacion', errors: errores });
      return;
    }
    setGuardando(true);
    onOcupado(true);
    setError(null);
    const cuerpo: Record<string, unknown> = {
      nombre: opcional(datos.nombre),
      modalidad: datos.modalidad,
      fecha_inicio: opcional(datos.fecha_inicio),
      fecha_fin: opcional(datos.fecha_fin),
      cupos_maximos: Number(cuposLimpios),
    };
    const resultado = convocatoria
      ? await ejecutar<Respuesta>(`academico/convocatorias/${convocatoria.identificador}`, 'PUT', { ...cuerpo, _revision: convocatoria.revision })
      : await ejecutar<Respuesta>('academico/convocatorias', 'POST', { ...cuerpo, curso_id: curso === '' ? null : Number(curso) });
    setGuardando(false);
    onOcupado(false);
    if (resultado.ok) onGuardado(resultado.datos.message, resultado.datos.data.identificador);
    else setError(resultado.error);
  }

  const err = (campo: string) => errorDeCampo(error, campo);

  return (
    <form onSubmit={(evento) => void enviar(evento)} noValidate className="space-y-4">
      {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
      {error?.code === 'validacion' ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}
      {convocatoria ? null : cursoInicial ? (
        <section aria-labelledby="titulo-convocatoria-curso" className="space-y-1">
          <h3 id="titulo-convocatoria-curso" className="text-sm font-semibold text-panel-text">Curso</h3>
          <p className="rounded-lg border border-panel-border bg-panel-bg px-3 py-2 text-sm text-panel-text">
            <span className="font-medium">{cursoInicial.nombre}</span>{' '}
            <span className="font-mono text-xs text-panel-muted">({cursoInicial.codigo})</span>
          </p>
        </section>
      ) : (
        <SelectorRemoto
          etiqueta="Curso"
          requerido
          valor={cursoElegido ? { id: cursoElegido.id, texto: cursoElegido.codigo ? `${cursoElegido.codigo} · ${cursoElegido.nombre}` : cursoElegido.nombre } : null}
          onCambiar={elegirCurso}
          buscar={buscarCursos}
          marcador="Busca por código o nombre"
          ayuda="Solo cursos activos. Al elegirlo se propone su modalidad."
          error={err('curso_id')}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo
            etiqueta="Nombre (opcional)"
            value={datos.nombre}
            onChange={cambiar('nombre')}
            error={err('nombre')}
            maxLength={160}
            placeholder={nombreSugerido(convocatoria ? null : cursoElegido, datos.fecha_inicio) || undefined}
            ayuda="Si lo dejas vacío se usa el del curso."
          />
          {!convocatoria && datos.nombre === '' && cursoElegido && FECHA.test(datos.fecha_inicio) ? (
            <button
              type="button"
              onClick={() => setDatos((actuales) => ({ ...actuales, nombre: nombreSugerido(cursoElegido, actuales.fecha_inicio) }))}
              className="mt-1 text-xs font-semibold text-academico-700 hover:underline"
            >
              Usar «{nombreSugerido(cursoElegido, datos.fecha_inicio)}»
            </button>
          ) : null}
        </div>
        <CampoSeleccion
          etiqueta="Modalidad"
          value={datos.modalidad}
          onChange={cambiar('modalidad')}
          error={err('modalidad')}
          // Una edición antigua puede conservar su modalidad histórica; las nuevas solo son presenciales o virtuales.
          opciones={convocatoria && !(convocatoria.modalidad in MODALIDADES_NUEVAS)
            ? { ...MODALIDADES_NUEVAS, [convocatoria.modalidad]: ETIQUETAS.modalidad[convocatoria.modalidad as keyof typeof ETIQUETAS.modalidad] ?? convocatoria.modalidad }
            : MODALIDADES_NUEVAS}
        />
        <Campo etiqueta="Cupos máximos" type="text" inputMode="numeric" filtro="digitos" maxLength={2} value={datos.cupos_maximos} onChange={cambiar('cupos_maximos')} error={err('cupos_maximos')} ayuda={`Entre 1 y ${MAX_CUPOS_EDICION}.`} required />
        <Campo etiqueta="Inicio" type="date" min="2020-01-01" max="2035-12-31" value={datos.fecha_inicio} onChange={cambiar('fecha_inicio')} error={err('fecha_inicio')} required />
        <Campo etiqueta="Fin" type="date" min={datos.fecha_inicio || '2020-01-01'} max="2035-12-31" value={datos.fecha_fin} onChange={cambiar('fecha_fin')} error={errorFechas ?? err('fecha_fin')} required />
      </div>
      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCancelar} disabled={guardando}>Cancelar</Boton>
        <Boton type="submit" cargando={guardando} disabled={!convocatoria && curso === ''}>{convocatoria ? 'Guardar cambios' : 'Registrar convocatoria'}</Boton>
      </div>
    </form>
  );
}

/** «Nueva convocatoria» del listado o de la ficha de un curso. */
export function BotonNuevaConvocatoria({ cursoInicial }: { cursoInicial?: CursoOpcion } = {}) {
  const puede = usePuede('convocatorias.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Boton icono={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>Nueva convocatoria</Boton>
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar convocatoria" descripcion="Una edición de un curso con sus fechas, cupos y horario." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioConvocatoria
          cursoInicial={cursoInicial}
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(mensaje, identificador) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            router.push(`${LISTADO}/${identificador}`);
          }}
        />
      </Dialogo>
    </>
  );
}

const ACCION_ESTADO: Record<EstadoConvocatoria, { texto: string; icono: typeof Play; secundaria: boolean }> = {
  borrador: { texto: 'Borrador', icono: Play, secundaria: true },
  abierta: { texto: 'Abrir inscripciones', icono: DoorOpen, secundaria: false },
  en_curso: { texto: 'Iniciar', icono: Play, secundaria: false },
  cerrada: { texto: 'Cerrar convocatoria', icono: CheckCheck, secundaria: false },
  cancelada: { texto: 'Cancelar convocatoria', icono: CircleX, secundaria: true },
};

/** Acciones del detalle: cambios de estado permitidos y edición. Cerrar y cancelar piden confirmación y su permiso propio. */
export function AccionesConvocatoria({ convocatoria, transiciones }: { convocatoria: ConvocatoriaDetalle; transiciones: readonly EstadoConvocatoria[] }) {
  const puedeEditar = usePuede('convocatorias.editar');
  const puedeCrear = usePuede('convocatorias.crear');
  const puedeCerrar = usePuede('convocatorias.cerrar');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [editando, setEditando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [sigNombre, setSigNombre] = useState(convocatoria.nombre_propio ?? '');
  const [sigInicio, setSigInicio] = useState('');
  const [sigFin, setSigFin] = useState('');
  const [sigCupos, setSigCupos] = useState(String(convocatoria.cupos.maximos));
  const [sigAbrir, setSigAbrir] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [estadoEnCurso, setEstadoEnCurso] = useState<EstadoConvocatoria | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [confirmar, setConfirmar] = useState<'cerrada' | 'cancelada' | null>(null);

  const visibles = transiciones.filter((estado) => (estado === 'cerrada' || estado === 'cancelada' ? puedeCerrar : puedeEditar));

  async function cambiarEstado(estado: EstadoConvocatoria) {
    setEstadoEnCurso(estado);
    setOcupado(true);
    setError(null);
    const resultado = await ejecutar<Respuesta>(`academico/convocatorias/${convocatoria.identificador}/estado`, 'POST', { estado, _revision: convocatoria.revision });
    setOcupado(false);
    setEstadoEnCurso(null);
    if (!resultado.ok) {
      setError(resultado.error);
      // La revisión quedó obsoleta: se relee para que el siguiente intento use la vigente.
      if (resultado.estado === 412) router.refresh();
      return;
    }
    setConfirmar(null);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  const vigente = transiciones.length > 0;

  return (
    <>
      {visibles.map((estado) => {
        const accion = ACCION_ESTADO[estado];
        const Icono = accion.icono;
        return (
          <Boton
            key={estado}
            variante={accion.secundaria ? 'secundario' : 'primario'}
            icono={<Icono className="h-4 w-4" aria-hidden="true" />}
            cargando={estadoEnCurso === estado}
            disabled={ocupado && estadoEnCurso !== estado}
            onClick={() => (estado === 'cerrada' || estado === 'cancelada' ? (setError(null), setConfirmar(estado)) : void cambiarEstado(estado))}
          >
            {accion.texto}
          </Boton>
        );
      })}
      {puedeEditar && vigente ? <Boton variante="secundario" icono={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={() => { setError(null); setEditando(true); }}>Editar</Boton> : null}
      {puedeCrear && (convocatoria.modalidad === 'presencial' || convocatoria.modalidad === 'virtual') ? (
        <Boton
          variante="fantasma"
          icono={<CopyPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => {
            setError(null);
            setSigNombre(convocatoria.nombre_propio ?? '');
            setSigCupos(String(convocatoria.cupos.maximos));
            const propuestas = fechasSiguiente(convocatoria.fecha_inicio, convocatoria.fecha_fin);
            setSigInicio(propuestas.inicio);
            setSigFin(propuestas.fin);
            setDuplicando(true);
          }}
        >
          Abrir siguiente convocatoria
        </Boton>
      ) : null}
      <Boton
        variante="fantasma"
        icono={<Copy className="h-4 w-4" aria-hidden="true" />}
        onClick={async () => {
          const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/edicion/${convocatoria.codigo}`;
          const ok = await copiarAlPortapapeles(url);
          mostrar(ok ? 'exito' : 'error', ok ? 'Enlace público del cronograma copiado.' : 'No se pudo copiar.');
        }}
      >
        Copiar cronograma
      </Boton>
      {error && !editando && !duplicando && confirmar === null ? <p role="alert" className="basis-full text-sm text-estado-error">{error.message}</p> : null}

      <Dialogo abierto={editando} lado="centro" ancho="xl" titulo="Editar convocatoria" descripcion={convocatoria.codigo} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <FormularioConvocatoria
          convocatoria={convocatoria}
          onOcupado={setOcupado}
          onCancelar={() => setEditando(false)}
          onGuardado={(mensaje) => {
            setEditando(false);
            mostrar('exito', mensaje);
            router.refresh();
          }}
        />
      </Dialogo>

      <Dialogo abierto={confirmar !== null} titulo={confirmar === 'cerrada' ? 'Cerrar convocatoria' : 'Cancelar convocatoria'} descripcion={convocatoria.codigo} onCerrar={() => setConfirmar(null)} bloqueado={ocupado} ancho="sm">
        <div className="space-y-4">
          {error ? <Alerta tipo="error">{error.message}</Alerta> : null}
          <p className="text-sm text-panel-text">Una edición {confirmar === 'cerrada' ? 'cerrada' : 'cancelada'} ya no se puede editar ni reabrir.</p>
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setConfirmar(null)} disabled={ocupado}>Volver</Boton>
            <Boton variante="peligro" cargando={ocupado} onClick={() => confirmar !== null && void cambiarEstado(confirmar)}>{confirmar === 'cerrada' ? 'Cerrar convocatoria' : 'Cancelar convocatoria'}</Boton>
          </div>
        </div>
      </Dialogo>

      <Dialogo abierto={duplicando} titulo="Abrir siguiente convocatoria" descripcion={`Copia curso, modalidad (${convocatoria.modalidad}) y ${convocatoria.horarios.length} bloque(s) de horario.`} onCerrar={() => setDuplicando(false)} bloqueado={ocupado} ancho="sm">
        <form
          noValidate
          onSubmit={async (evento) => {
            evento.preventDefault();
            const errores: Record<string, string[]> = {};
            if (sigNombre.trim() !== '' && !esTextoSeguro(sigNombre)) errores.nombre = ['El nombre contiene caracteres no permitidos.'];
            if (!esFechaCalendarioValida(sigInicio) || sigInicio < '2020-01-01' || sigInicio > '2035-12-31') {
              errores.fecha_inicio = ['Indica una fecha de inicio válida entre 2020 y 2035.'];
            }
            if (!esFechaCalendarioValida(sigFin) || sigFin < '2020-01-01' || sigFin > '2035-12-31') {
              errores.fecha_fin = ['Indica una fecha de fin válida entre 2020 y 2035.'];
            } else if (sigInicio !== '' && sigFin < sigInicio) {
              errores.fecha_fin = ['La fecha de fin debe ser igual o posterior al inicio.'];
            }
            const cuposLimpios = sigCupos.trim();
            if (cuposLimpios !== '' && (!/^\d+$/.test(cuposLimpios) || Number(cuposLimpios) < 1 || Number(cuposLimpios) > MAX_CUPOS_EDICION)) {
              errores.cupos_maximos = [`Indica un número entero entre 1 y ${MAX_CUPOS_EDICION}.`];
            }
            if (Object.keys(errores).length > 0) {
              setError({ message: 'Revisa los campos marcados.', code: 'validacion', errors: errores });
              return;
            }
            setOcupado(true);
            setError(null);
            const r = await ejecutar<Respuesta>(`academico/convocatorias/${convocatoria.identificador}/siguiente`, 'POST', {
              fecha_inicio: sigInicio,
              fecha_fin: sigFin,
              nombre: opcional(sigNombre),
              cupos_maximos: cuposLimpios === '' ? null : Number(cuposLimpios),
              abrir: sigAbrir,
            });
            setOcupado(false);
            if (!r.ok) {
              setError(r.error);
              return;
            }
            setDuplicando(false);
            mostrar('exito', r.datos.message);
            router.push(`${LISTADO}/${r.datos.data.identificador}`);
          }}
          className="space-y-4"
        >
          {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
          {error?.code === 'validacion' ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}
          <Campo etiqueta="Nombre de la nueva convocatoria (opcional)" value={sigNombre} onChange={(e) => setSigNombre(e.target.value)} maxLength={160} error={errorDeCampo(error, 'nombre')} />
          <p className="text-xs text-panel-muted">Fechas propuestas: una semana después del fin de esta convocatoria, con la misma duración. Puedes cambiarlas.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              etiqueta="Fecha de inicio"
              type="date"
              required
              min="2020-01-01"
              max="2035-12-31"
              value={sigInicio}
              onChange={(e) => {
                const nuevo = e.target.value;
                // Al mover el inicio, el fin se desplaza para conservar la duración de la convocatoria original.
                if (/^\d{4}-\d{2}-\d{2}$/.test(nuevo)) setSigFin(sumarDias(nuevo, Math.max(0, diasEntre(convocatoria.fecha_inicio, convocatoria.fecha_fin))));
                setSigInicio(nuevo);
              }}
              error={errorDeCampo(error, 'fecha_inicio')}
            />
            <Campo etiqueta="Fecha de fin" type="date" required min={sigInicio || '2020-01-01'} max="2035-12-31" value={sigFin} onChange={(e) => setSigFin(e.target.value)} error={errorDeCampo(error, 'fecha_fin')} />
          </div>
          <Campo etiqueta="Cupos máximos" type="text" inputMode="numeric" filtro="digitos" maxLength={2} value={sigCupos} onChange={(e) => setSigCupos(e.target.value)} ayuda={`Entre 1 y ${MAX_CUPOS_EDICION}.`} error={errorDeCampo(error, 'cupos_maximos')} />
          <label className="flex items-center gap-2 text-sm text-panel-text">
            <input type="checkbox" checked={sigAbrir} onChange={(e) => setSigAbrir(e.target.checked)} className="h-4 w-4 rounded border-panel-border" />
            Abrir inmediatamente para matrículas
          </label>
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setDuplicando(false)} disabled={ocupado}>Cancelar</Boton>
            <Boton type="submit" cargando={ocupado}>Crear convocatoria</Boton>
          </div>
        </form>
      </Dialogo>
    </>
  );
}

interface BloqueEditable {
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
}

const aEditable = (h: HorarioConvocatoria): BloqueEditable => ({ dia_semana: String(h.dia_semana), hora_inicio: h.hora_inicio, hora_fin: h.hora_fin });

/** Editor de horarios: se envían todos los bloques juntos (reemplazan a los anteriores) con la revisión de la convocatoria. */
export function EditorHorarios({ convocatoria, editable }: { convocatoria: ConvocatoriaDetalle; editable: boolean }) {
  const puede = usePuede('convocatorias.editar') && editable;
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [editando, setEditando] = useState(false);
  const [bloques, setBloques] = useState<BloqueEditable[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<ErrorPanel | null>(null);

  const abrir = () => {
    setBloques(convocatoria.horarios.map(aEditable));
    setError(null);
    setEditando(true);
  };
  const cambiar = (indice: number, campo: keyof BloqueEditable, valor: string) => setBloques((actuales) => actuales.map((b, i) => (i === indice ? { ...b, [campo]: valor } : b)));

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const errores: Record<string, string[]> = {};
    const HORA = /^\d{2}:\d{2}$/;
    bloques.forEach((b, i) => {
      if (!HORA.test(b.hora_inicio)) errores[`horarios.${i}.hora_inicio`] = ['Indica la hora de inicio.'];
      if (!HORA.test(b.hora_fin)) errores[`horarios.${i}.hora_fin`] = ['Indica la hora de fin.'];
      else if (HORA.test(b.hora_inicio) && b.hora_fin <= b.hora_inicio) {
        errores[`horarios.${i}.hora_fin`] = ['La hora de fin debe ser posterior a la hora de inicio.'];
      }
    });
    if (Object.keys(errores).length === 0) {
      for (let i = 0; i < bloques.length; i++) {
        for (let j = i + 1; j < bloques.length; j++) {
          if (bloques[i].dia_semana === bloques[j].dia_semana && bloques[i].hora_inicio < bloques[j].hora_fin && bloques[j].hora_inicio < bloques[i].hora_fin) {
            errores[`horarios.${j}.hora_inicio`] = ['Este bloque se cruza con otro horario del mismo día.'];
          }
        }
      }
    }
    if (Object.keys(errores).length > 0) {
      setError({ message: 'Revisa los bloques marcados.', code: 'validacion', errors: errores });
      return;
    }
    setOcupado(true);
    setError(null);
    const horarios = bloques.map((b) => ({
      dia_semana: Number(b.dia_semana),
      hora_inicio: b.hora_inicio,
      hora_fin: b.hora_fin,
    }));
    const resultado = await ejecutar<Respuesta>(`academico/convocatorias/${convocatoria.identificador}/horarios`, 'PUT', { horarios, _revision: convocatoria.revision });
    setOcupado(false);
    if (!resultado.ok) {
      setError(resultado.error);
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
        <p className="text-sm text-panel-muted">Todavía no hay horario.</p>
      ) : (
        <ul className="divide-y divide-panel-border rounded-lg border border-panel-border">
          {convocatoria.horarios.map((h, n) => (
            <li key={`${h.dia_semana}-${h.hora_inicio}-${n}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
              <span className="w-24 font-medium text-panel-text">{ETIQUETAS.diaSemana[String(h.dia_semana) as keyof typeof ETIQUETAS.diaSemana]}</span>
              <span className="text-panel-text">{h.hora_inicio} – {h.hora_fin}</span>
            </li>
          ))}
        </ul>
      )}
      {puede ? <Boton variante="secundario" icono={<CalendarClock className="h-4 w-4" aria-hidden="true" />} onClick={abrir}>Editar horario</Boton> : null}

      <Dialogo abierto={editando} lado="centro" ancho="xl" titulo="Editar horario" descripcion={convocatoria.codigo} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <form onSubmit={(evento) => void guardar(evento)} noValidate className="space-y-4">
          {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
          {error?.code === 'validacion' ? <Alerta tipo="error">{Object.values(error.errors ?? {})[0]?.[0] ?? 'Revisa los bloques marcados.'}</Alerta> : null}
          {bloques.length === 0 ? <p className="text-sm text-panel-muted">Sin bloques: al guardar se quitará el horario.</p> : null}
          {bloques.map((b, i) => (
            <fieldset key={i} className="grid gap-3 rounded-lg border border-panel-border p-3 sm:grid-cols-4">
              <legend className="px-1 text-xs font-semibold text-panel-muted">Bloque {i + 1}</legend>
              <CampoSeleccion etiqueta="Día" value={b.dia_semana} onChange={(e) => cambiar(i, 'dia_semana', e.target.value)} error={errorDeCampo(error, `horarios.${i}.dia_semana`)} opciones={ETIQUETAS.diaSemana} />
              <Campo etiqueta="Desde" type="time" value={b.hora_inicio} onChange={(e) => cambiar(i, 'hora_inicio', e.target.value)} error={errorDeCampo(error, `horarios.${i}.hora_inicio`)} required />
              <Campo etiqueta="Hasta" type="time" value={b.hora_fin} onChange={(e) => cambiar(i, 'hora_fin', e.target.value)} error={errorDeCampo(error, `horarios.${i}.hora_fin`)} required />
              <div className="flex items-end">
                <Boton variante="secundario" className="w-full" icono={<Trash2 className="h-4 w-4" aria-hidden="true" />} onClick={() => setBloques((actuales) => actuales.filter((_, j) => j !== i))}>Quitar</Boton>
              </div>
            </fieldset>
          ))}
          <Boton variante="secundario" icono={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setBloques((actuales) => [...actuales, { dia_semana: '1', hora_inicio: '', hora_fin: '' }])}>Agregar bloque</Boton>
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={() => setEditando(false)} disabled={ocupado}>Cancelar</Boton>
            <Boton type="submit" cargando={ocupado}>Guardar horario</Boton>
          </div>
        </form>
      </Dialogo>
    </div>
  );
}
