'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import type { CursoDetalle, PublicacionCurso, SugerenciasFicha } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { ETIQUETAS, hoyLima, sumarDias } from '@/lib/panel/formato';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { rutaRelativaStorage, vigenciaDe, type RespuestaPublicacion as Respuesta } from './comun';

/** Días de vigencia que se sugieren si Laravel no envía la propuesta. */
const VIGENCIA_SUGERIDA_DIAS = 30;
const MAX_IMAGEN_BYTES = 2 * 1024 * 1024;
const TIPOS_IMAGEN = new Set(['image/jpeg', 'image/png', 'image/webp']);

const CAMPOS = ['titulo', 'resumen', 'modalidad', 'horario', 'fecha_inicio', 'duracion', 'certificacion', 'temario', 'inscripcion', 'vigente_desde', 'vigente_hasta'] as const;
type DatosFicha = Record<(typeof CAMPOS)[number], string>;

/** Estos cuatro salen siempre del curso al abrir el formulario, también en una ficha que ya existe. */
const DEL_CURSO = [['titulo', 'Nombre'], ['modalidad', 'Modalidad'], ['duracion', 'Duración'], ['horario', 'Horario']] as const;

function ayudaDescripcion(esNueva: boolean, aviso: SugerenciasFicha['resumen_aviso'] | undefined, copiada: boolean): string {
  if (!esNueva) return 'Es la que se muestra en la web. Hasta 500 caracteres.';
  if (aviso === 'privado') return 'La descripción del curso no se copió: tiene teléfonos, correos o palabras que la web no admite (por ejemplo, «estudiantes»). Escríbela aquí.';
  if (aviso === 'recortado') return 'Se copió la descripción del curso, recortada a 500 caracteres. Revísala.';
  return copiada ? 'Copiada de la descripción del curso. Puedes ajustarla.' : 'Hasta 500 caracteres.';
}

/** Bloque con título dentro del formulario. */
function Grupo({ id, titulo, ayuda, children }: { id: string; titulo: string; ayuda?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className="rounded-xl border border-panel-border p-4 sm:p-5">
      <h3 id={id} className="font-heading text-base font-semibold text-panel-text">{titulo}</h3>
      {ayuda ? <p className="mt-1 text-sm text-panel-muted">{ayuda}</p> : null}
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function FormularioFicha({ curso, datos, onGuardado, onActualizarParcial, onCancelar, onOcupado, onExpirada }: {
  curso: CursoDetalle;
  datos: PublicacionCurso;
  onGuardado: (datos: PublicacionCurso, mensaje: string) => void;
  onActualizarParcial: (datos: PublicacionCurso) => void;
  onCancelar: () => void;
  onOcupado: (ocupado: boolean) => void;
  onExpirada: () => void;
}) {
  const { ejecutar, subir } = useOperacionPanel();
  const ficha = datos.ficha;
  // Hoy se calcula una vez al abrir el formulario; con ficha nueva se sugieren hoy y 30 días de vigencia.
  const [hoy] = useState(() => hoyLima());
  const aviso = vigenciaDe(ficha, hoy);
  const sugerencias = datos.sugerencias;
  // Los valores se fijan al abrir: los cuatro del curso y el resto según lo guardado en la ficha. La descripción solo se
  // copia del curso en una ficha nueva; fecha de inicio, certificación, temario e inscripción nunca se completan solos.
  const [valores, setValores] = useState<DatosFicha>(() => ({
    titulo: sugerencias?.titulo ?? curso.nombre,
    modalidad: sugerencias?.modalidad ?? curso.modalidad,
    duracion: sugerencias?.duracion ?? '',
    horario: sugerencias?.horario ?? '',
    resumen: ficha ? ficha.resumen : (sugerencias?.resumen ?? ''),
    fecha_inicio: ficha?.fecha_inicio ?? '',
    certificacion: ficha?.certificacion ?? '',
    temario: ficha?.temario ?? '',
    inscripcion: ficha?.inscripcion ?? '',
    vigente_desde: ficha?.vigente_desde ?? sugerencias?.vigente_desde ?? hoy,
    vigente_hasta: ficha?.vigente_hasta ?? sugerencias?.vigente_hasta ?? sumarDias(hoy, VIGENCIA_SUGERIDA_DIAS),
  }));
  // Nada cambia sin que se vea: se nombra lo que difiere de lo publicado.
  const [actualizados] = useState<string[]>(() =>
    ficha === null ? [] : DEL_CURSO.filter(([campo]) => (ficha[campo] ?? '').trim() !== valores[campo].trim()).map(([, nombre]) => nombre));
  const [confirmada, setConfirmada] = useState(false);
  const [imagenArchivo, setImagenArchivo] = useState<File | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(() => rutaRelativaStorage(ficha?.imagen_url));
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [errorImagen, setErrorImagen] = useState<string | null>(null);
  const inputImagen = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<ErrorPanel | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    return () => {
      if (vistaPrevia?.startsWith('blob:')) URL.revokeObjectURL(vistaPrevia);
    };
  }, [vistaPrevia]);

  const cambiar = (campo: keyof DatosFicha) => (evento: { target: { value: string } }) =>
    setValores((actuales) => ({ ...actuales, [campo]: evento.target.value }));

  function alElegirImagen(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;
    if (!TIPOS_IMAGEN.has(archivo.type)) {
      setErrorImagen('Solo se admiten imágenes JPG, PNG o WebP.');
      evento.target.value = '';
      return;
    }
    if (archivo.size > MAX_IMAGEN_BYTES) {
      setErrorImagen('La imagen no puede superar los 2 MB.');
      evento.target.value = '';
      return;
    }
    setErrorImagen(null);
    setQuitarImagen(false);
    setImagenArchivo(archivo);
    setVistaPrevia((previa) => {
      if (previa?.startsWith('blob:')) URL.revokeObjectURL(previa);
      return URL.createObjectURL(archivo);
    });
  }

  function alQuitarImagen() {
    setErrorImagen(null);
    setImagenArchivo(null);
    setQuitarImagen(true);
    setVistaPrevia((previa) => {
      if (previa?.startsWith('blob:')) URL.revokeObjectURL(previa);
      return null;
    });
    if (inputImagen.current) inputImagen.current.value = '';
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardando) return;
    if (errorImagen && imagenArchivo === null) {
      setErrorImagen(null);
    }

    setGuardando(true);
    onOcupado(true);
    setError(null);

    const cuerpo = {
      ...Object.fromEntries(CAMPOS.map((campo) => [campo, valores[campo].trim() === '' ? null : valores[campo].trim()])),
      confirmacion_publica: confirmada,
      _revision: datos.revision,
    };
    const resultado = await ejecutar<Respuesta>(`academico/cursos/${curso.id}/publicacion`, 'PUT', cuerpo);

    if (!resultado.ok) {
      setGuardando(false);
      onOcupado(false);
      setError(resultado.error);
      if (resultado.estado === 412) onExpirada();
      return;
    }

    let datosFinales = resultado.datos.data;
    onActualizarParcial(datosFinales);
    const mensajeBase = resultado.datos.message ?? 'La ficha pública fue autorizada.';

    if (imagenArchivo) {
      const formulario = new FormData();
      formulario.append('imagen', imagenArchivo);
      formulario.append('_revision', datosFinales.revision);
      const subido = await subir<Respuesta>(`academico/cursos/${curso.id}/publicacion/imagen`, formulario);
      if (!subido.ok) {
        setGuardando(false);
        onOcupado(false);
        setError(subido.error);
        if (subido.estado === 412) onExpirada();
        return;
      }
      datosFinales = subido.datos.data;
    } else if (quitarImagen && ficha?.imagen_url) {
      const eliminado = await ejecutar<Respuesta>(`academico/cursos/${curso.id}/publicacion/imagen/eliminar`, 'POST', {
        _revision: datosFinales.revision,
      });
      if (!eliminado.ok) {
        setGuardando(false);
        onOcupado(false);
        setError(eliminado.error);
        if (eliminado.estado === 412) onExpirada();
        return;
      }
      datosFinales = eliminado.datos.data;
    }

    setGuardando(false);
    onOcupado(false);
    onGuardado(datosFinales, mensajeBase);
  }

  const err = (campo: string) => errorDeCampo(error, campo);

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
      {error?.code === 'validacion' ? <Alerta tipo="error">{err('revision') ?? 'Revisa los campos marcados.'}</Alerta> : null}

      {aviso === 'programada' || aviso === 'vencida' ? (
        <Alerta tipo="aviso">Las fechas guardadas están {aviso === 'vencida' ? 'vencidas' : 'programadas para el futuro'}. Revísalas antes de publicar.</Alerta>
      ) : null}
      <Grupo
        id="ficha-grupo-curso"
        titulo="Datos del curso"
        ayuda={
          <>
            Nombre, modalidad, duración y horario se toman del curso.
            {actualizados.length > 0 ? <strong className="mt-1 block font-semibold text-panel-text">Se actualizaron: {actualizados.join(', ')}. Se verán en la web al publicar.</strong> : null}
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre" value={valores.titulo} onChange={cambiar('titulo')} error={err('titulo')} required maxLength={120} className="sm:col-span-2" />
          <CampoSeleccion etiqueta="Modalidad" value={valores.modalidad} onChange={cambiar('modalidad')} error={err('modalidad')} opciones={ETIQUETAS.modalidad} />
          <Campo etiqueta="Duración" value={valores.duracion} onChange={cambiar('duracion')} error={err('duracion')} maxLength={120} />
          <Campo etiqueta="Horario" value={valores.horario} onChange={cambiar('horario')} error={err('horario')} maxLength={200} className="sm:col-span-2" />
        </div>
      </Grupo>

      <Grupo id="ficha-grupo-descripcion" titulo="Descripción e imagen">
        <div className="space-y-4">
          <CampoArea
            etiqueta="Descripción"
            value={valores.resumen}
            onChange={cambiar('resumen')}
            error={err('resumen')}
            ayuda={ayudaDescripcion(ficha === null, sugerencias?.resumen_aviso, Boolean(sugerencias?.resumen))}
            required
            rows={4}
            maxLength={500}
          />
          <div className="rounded-lg border border-panel-border bg-stone-50/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-panel-text">Imagen referencial (opcional)</p>
                <p className="text-xs text-panel-muted">JPG, PNG o WebP de hasta 2 MB. Se muestra en la tarjeta pública del curso.</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={inputImagen}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  aria-label="Seleccionar imagen referencial del curso"
                  onChange={alElegirImagen}
                />
                <Boton variante="secundario" type="button" icono={<ImagePlus className="h-4 w-4" aria-hidden="true" />} onClick={() => inputImagen.current?.click()} disabled={guardando}>
                  {vistaPrevia ? 'Cambiar imagen' : 'Subir imagen'}
                </Boton>
                {vistaPrevia ? (
                  <Boton variante="fantasma" type="button" icono={<Trash2 className="h-4 w-4" aria-hidden="true" />} onClick={alQuitarImagen} disabled={guardando}>
                    Quitar
                  </Boton>
                ) : null}
              </div>
            </div>
            {vistaPrevia ? (
              <div className="mt-3 overflow-hidden rounded-lg border border-panel-border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={vistaPrevia} alt="Vista previa de la imagen referencial" className="h-40 w-full object-cover" />
              </div>
            ) : null}
            {errorImagen || err('imagen') ? <p className="mt-2 text-sm text-estado-error">{errorImagen ?? err('imagen')}</p> : null}
          </div>
        </div>
      </Grupo>

      <Grupo id="ficha-grupo-adicional" titulo="Información adicional" ayuda="Todo es opcional.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Fecha de inicio"
            type="date"
            min={sumarDias(hoy, 1)}
            ayuda="Desde mañana. Si el curso ya empezó, déjala vacía."
            value={valores.fecha_inicio}
            onChange={cambiar('fecha_inicio')}
            error={err('fecha_inicio')}
          />
          <Campo etiqueta="Certificación" value={valores.certificacion} onChange={cambiar('certificacion')} error={err('certificacion')} maxLength={200} placeholder="Ej. Certificado físico y digital" />
          <CampoArea etiqueta="Temario / lo que aprenderás" value={valores.temario} onChange={cambiar('temario')} error={err('temario')} rows={4} maxLength={1500} placeholder="Escribe un tema o requisito por línea" className="sm:col-span-2" />
          <Campo etiqueta="Cómo inscribirse" value={valores.inscripcion} onChange={cambiar('inscripcion')} error={err('inscripcion')} maxLength={400} className="sm:col-span-2" />
        </div>
      </Grupo>

      <Grupo id="ficha-grupo-vigencia" titulo="Vigencia y confirmación" ayuda="La ficha se muestra en la web entre estas dos fechas.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Vigente desde" type="date" value={valores.vigente_desde} onChange={cambiar('vigente_desde')} error={err('vigente_desde')} required />
          <Campo etiqueta="Vigente hasta" type="date" value={valores.vigente_hasta} onChange={cambiar('vigente_hasta')} error={err('vigente_hasta')} required />
        </div>
      </Grupo>

      <div>
        <label className="flex items-start gap-2 text-sm text-panel-text">
          <input type="checkbox" checked={confirmada} onChange={(evento) => {
              setConfirmada(evento.target.checked);
              setError((previo) => (previo?.errors?.confirmacion_publica ? { ...previo, errors: { ...previo.errors, confirmacion_publica: [] } } : previo));
            }} className="mt-0.5 h-4 w-4 rounded border-panel-border accent-academico-700" />
          Confirmo que este contenido puede mostrarse públicamente en el sitio web.
        </label>
        {err('confirmacion_publica') ? <p className="mt-1.5 text-sm text-estado-error">{err('confirmacion_publica')}</p> : null}
      </div>

      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCancelar} disabled={guardando}>Cancelar</Boton>
        <Boton type="submit" cargando={guardando}>Autorizar y publicar</Boton>
      </div>
    </form>
  );
}
