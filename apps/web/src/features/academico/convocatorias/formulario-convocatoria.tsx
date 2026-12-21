'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type FormEvent } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Casilla } from '@/components/shared/ui/casilla';
import { Campo, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { SelectorRemoto, type OpcionRemota } from '@/components/shared/ui/selector-remoto';
import { Button } from '@/components/ui/button';
import type { ConvocatoriaDetalle, CursoResumen } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { ETIQUETAS } from '@/lib/panel/formato';
import { CUPOS_MAXIMOS_CONVOCATORIA, FECHA_MAXIMA, FECHA_MINIMA } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { fechaCompleta, nombreSugerido, validarConvocatoria, type DatosConvocatoria } from './esquemas';

export type RespuestaConvocatoria = { message: string; data: ConvocatoriaDetalle };

export interface CursoOpcion {
  id: number;
  codigo: string;
  nombre: string;
  /** Con la modalidad, el formulario la propone al elegir el curso. Los cupos son de cada convocatoria, no del curso. */
  modalidad?: string;
}

/** Modalidades de las convocatorias nuevas (`Convocatoria::MODALIDADES_NUEVAS` en Laravel); «híbrido» solo es histórico. */
export const MODALIDADES_NUEVAS: Record<string, string> = {
  presencial: ETIQUETAS.modalidad.presencial,
  virtual: ETIQUETAS.modalidad.virtual,
  semipresencial: ETIQUETAS.modalidad.semipresencial,
};

export const opcional = (texto: string) => (texto.trim() === '' ? null : texto.trim());

/** Alta (con curso) o edición de una convocatoria. La edición envía la revisión para no pisar cambios ajenos. */
export function FormularioConvocatoria({
  convocatoria,
  cursoInicial,
  onGuardado,
  onCancelar,
  onOcupado,
}: {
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
    cupos_maximos: String(convocatoria?.cupos.maximos ?? CUPOS_MAXIMOS_CONVOCATORIA),
  });
  const [cursoElegido, setCursoElegido] = useState<CursoOpcion | null>(cursoInicial ?? null);
  const [cursosVistos, setCursosVistos] = useState<Record<number, CursoOpcion>>({});
  // Solo en el alta: abrir inscripciones al guardar (si no, nace en borrador y nadie puede matricularse aún).
  const [abrir, setAbrir] = useState(true);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo: keyof DatosConvocatoria) => (evento: { target: { value: string } }) => setDatos((d) => ({ ...d, [campo]: evento.target.value }));

  const buscarCursos = useCallback(
    async (texto: string): Promise<OpcionRemota[] | null> => {
      const consulta = new URLSearchParams({ busqueda: texto.trim(), estado: 'activo' }).toString();
      const resultado = await ejecutar<{ data: CursoResumen[] }>(`academico/cursos?${consulta}`);
      if (!resultado.ok) return null;
      setCursosVistos((previos) => ({
        ...previos,
        ...Object.fromEntries(resultado.datos.data.map((c) => [c.id, { id: c.id, codigo: c.codigo, nombre: c.nombre, modalidad: c.modalidad }])),
      }));
      return resultado.datos.data.map((c) => ({ id: c.id, texto: `${c.codigo} · ${c.nombre}` }));
    },
    [ejecutar],
  );

  /** Al elegir el curso se propone su modalidad (si es presencial o virtual), sin pisar lo ya escrito. */
  function elegirCurso(opcion: OpcionRemota | null) {
    const elegido = opcion ? (cursosVistos[opcion.id] ?? { id: opcion.id, codigo: '', nombre: opcion.texto }) : null;
    setCursoElegido(elegido);
    if (elegido?.modalidad && elegido.modalidad in MODALIDADES_NUEVAS) setDatos((d) => ({ ...d, modalidad: elegido.modalidad as string }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const errores = validarConvocatoria(datos, convocatoria ? undefined : (cursoElegido?.id ?? null));
    if (errores) return setError({ message: 'Revisa los campos marcados.', code: 'validacion', errors: errores });
    setGuardando(true);
    onOcupado(true);
    setError(null);
    const cuerpo = {
      nombre: opcional(datos.nombre),
      modalidad: datos.modalidad,
      fecha_inicio: datos.fecha_inicio,
      fecha_fin: datos.fecha_fin,
      cupos_maximos: Number(datos.cupos_maximos.trim()),
    };
    const resultado = convocatoria
      ? await ejecutar<RespuestaConvocatoria>(`academico/convocatorias/${convocatoria.identificador}`, 'PUT', { ...cuerpo, _revision: convocatoria.revision })
      : await ejecutar<RespuestaConvocatoria>('academico/convocatorias', 'POST', { ...cuerpo, curso_id: cursoElegido?.id ?? null, abrir });
    setGuardando(false);
    onOcupado(false);
    if (resultado.ok) onGuardado(resultado.datos.message, resultado.datos.data.identificador);
    else setError(resultado.error);
  }

  const err = (campo: string) => errorDeCampo(error, campo);
  const sugerido = convocatoria ? '' : nombreSugerido(cursoElegido, datos.fecha_inicio);
  // Una convocatoria antigua puede conservar su modalidad histórica; las nuevas solo son presenciales o virtuales.
  const modalidades =
    convocatoria && !(convocatoria.modalidad in MODALIDADES_NUEVAS)
      ? { ...MODALIDADES_NUEVAS, [convocatoria.modalidad]: ETIQUETAS.modalidad[convocatoria.modalidad as keyof typeof ETIQUETAS.modalidad] ?? convocatoria.modalidad }
      : MODALIDADES_NUEVAS;

  return (
    <form onSubmit={(evento) => void enviar(evento)} noValidate className="space-y-4">
      {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
      {error?.code === 'validacion' ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}
      {convocatoria ? null : cursoInicial ? (
        <section aria-labelledby="titulo-convocatoria-curso" className="space-y-1">
          <h3 id="titulo-convocatoria-curso" className="text-sm font-semibold text-foreground">
            Curso
          </h3>
          <p className="rounded-control border border-border bg-muted px-3 py-2 text-sm text-foreground">
            <span className="font-medium">{cursoInicial.nombre}</span> <span className="font-panel-mono text-xs text-muted-foreground">({cursoInicial.codigo})</span>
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
            placeholder={sugerido || undefined}
            ayuda="Si lo dejas vacío se usa el del curso."
          />
          {!convocatoria && datos.nombre === '' && cursoElegido && fechaCompleta(datos.fecha_inicio) ? (
            <Button type="button" variant="link" size="sm" className="mt-1 h-auto text-xs" onClick={() => setDatos((d) => ({ ...d, nombre: sugerido }))}>
              Usar «{sugerido}»
            </Button>
          ) : null}
        </div>
        <CampoSeleccion etiqueta="Modalidad" value={datos.modalidad} onChange={cambiar('modalidad')} error={err('modalidad')} opciones={modalidades} />
        <Campo
          etiqueta="Cupos máximos"
          type="text"
          inputMode="numeric"
          filtro="digitos"
          maxLength={2}
          value={datos.cupos_maximos}
          onChange={cambiar('cupos_maximos')}
          error={err('cupos_maximos')}
          ayuda={`Cupos de esta convocatoria (1 a ${CUPOS_MAXIMOS_CONVOCATORIA}). Cada matrícula ocupa uno.`}
          required
        />
        <Campo etiqueta="Inicio" type="date" min={FECHA_MINIMA} max={FECHA_MAXIMA} value={datos.fecha_inicio} onChange={cambiar('fecha_inicio')} error={err('fecha_inicio')} required />
        <Campo
          etiqueta="Fin"
          type="date"
          min={datos.fecha_inicio || FECHA_MINIMA}
          max={FECHA_MAXIMA}
          value={datos.fecha_fin}
          onChange={cambiar('fecha_fin')}
          error={err('fecha_fin')}
          required
        />
      </div>
      {convocatoria ? null : (
        <Casilla
          etiqueta="Abrir inscripciones al guardar"
          ayuda={
            abrir
              ? 'Quedará «Abierta» y podrás matricular estudiantes de inmediato.'
              : 'Se guardará como «Borrador»: nadie podrá matricularse hasta que abras inscripciones desde su ficha.'
          }
          checked={abrir}
          onChange={(evento) => setAbrir(evento.target.checked)}
          disabled={guardando}
        />
      )}
      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={guardando} disabled={!convocatoria && !cursoElegido}>
          {convocatoria ? 'Guardar cambios' : 'Registrar convocatoria'}
        </Boton>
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
      <Boton icono={<Plus aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nueva convocatoria
      </Boton>
      <Dialogo
        abierto={abierto}
        lado="centro"
        ancho="xl"
        titulo="Registrar convocatoria"
        descripcion="Define cuándo se dicta el curso y cuántos cupos tiene. El horario se completa después, en su ficha."
        onCerrar={() => setAbierto(false)}
        bloqueado={ocupado}
      >
        <FormularioConvocatoria
          cursoInicial={cursoInicial}
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(mensaje, identificador) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            router.push(rutas.convocatorias.detalle(identificador));
          }}
        />
      </Dialogo>
    </>
  );
}
