'use client';

import { Globe, GlobeLock, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { Insignia } from '@/components/shared/ui/insignia';
import { ListaDatos, Seccion } from '@/components/shared/ui/tabla';
import type { CursoDetalle, PublicacionCurso, SugerenciasFicha } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { ETIQUETAS, fecha, hoyLima, sumarDias } from '@/lib/panel/formato';
import type { ErrorPanel } from '@/lib/panel/tipos';

type Respuesta = { message?: string; data: PublicacionCurso };

/** Vigencia de una ficha frente a hoy (Lima). Las fechas guardadas son AAAA-MM-DD y se comparan como texto. */
function vigenciaDe(ficha: { vigente_desde: string; vigente_hasta: string } | null, hoy: string): 'vigente' | 'programada' | 'vencida' | null {
  if (!ficha) return null;
  if (ficha.vigente_hasta < hoy) return 'vencida';
  if (ficha.vigente_desde > hoy) return 'programada';
  return 'vigente';
}

const suscribirVacio = () => () => {};

/** Días de vigencia que se sugieren al autorizar una ficha nueva. */
const VIGENCIA_SUGERIDA_DIAS = 30;
const MAX_IMAGEN_BYTES = 2 * 1024 * 1024;
const TIPOS_IMAGEN = new Set(['image/jpeg', 'image/png', 'image/webp']);

function rutaRelativaStorage(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname.startsWith('/storage/')) return parsed.pathname;
  } catch {
    // ignorar URL inválida
  }
  return url;
}

/**
 * Ficha pública del curso (sección del detalle). Solo se monta con `cursos.publicar`. La revisión (ETag) llega con
 * cada lectura y se devuelve al escribir: si otra persona cambió la ficha, Laravel responde 412 y no se guarda nada.
 * La visibilidad real depende además de la vigencia y de que el curso siga activo (lo decide el catálogo público).
 */
export function PanelPublicacion({ curso, prepararAlCargar = false }: { curso: CursoDetalle; prepararAlCargar?: boolean }) {
  const router = useRouter();
  const puede = usePuede('cursos.publicar');
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [estado, setEstado] = useState<{ tipo: 'cargando' } | { tipo: 'error'; texto: string } | { tipo: 'ok'; datos: PublicacionCurso }>({ tipo: 'cargando' });
  const [editando, setEditando] = useState<false | 'ficha' | 'curso'>(false);
  const [retirando, setRetirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [errorRetiro, setErrorRetiro] = useState<string | null>(null);

  // Cada cambio de `lectura` vuelve a pedir la ficha (reintento o revisión caducada).
  const [lectura, setLectura] = useState(0);
  const hoy = useSyncExternalStore(suscribirVacio, hoyLima, () => null);
  const cargar = useCallback(() => setLectura((n) => n + 1), []);

  const preparada = useRef(false);

  useEffect(() => {
    if (!puede) return;
    let vigente = true;
    void ejecutar<{ data: PublicacionCurso }>(`academico/cursos/${curso.id}/publicacion`).then((resultado) => {
      if (!vigente) return;
      setEstado(resultado.ok ? { tipo: 'ok', datos: resultado.datos.data } : { tipo: 'error', texto: resultado.error.message });
      // Recién registrado el curso: se abre una vez el formulario con los datos propuestos (sigue exigiendo confirmar y publicar).
      if (resultado.ok && prepararAlCargar && !preparada.current && resultado.datos.data.ficha === null && resultado.datos.data.publicable) {
        preparada.current = true;
        setEditando('ficha');
      }
    });
    return () => {
      vigente = false;
    };
  }, [puede, curso.id, ejecutar, lectura, prepararAlCargar]);

  if (!puede) {
    return (
      <Seccion id="titulo-ficha" titulo="Ficha pública" descripcion="Autorización editorial del curso en la web pública.">
        <p className="text-sm text-panel-muted">Tu rol no tiene permiso para ver ni editar la publicación editorial de este curso.</p>
      </Seccion>
    );
  }

  async function retirar(revision: string) {
    setOcupado(true);
    setErrorRetiro(null);
    const resultado = await ejecutar<Respuesta>(`academico/cursos/${curso.id}/publicacion/retirar`, 'POST', { _revision: revision });
    setOcupado(false);
    if (!resultado.ok) {
      setErrorRetiro(resultado.error.message);
      if (resultado.estado === 412) cargar();
      return;
    }
    setRetirando(false);
    mostrar('exito', resultado.datos.message ?? 'La ficha dejó de estar publicada.');
    setEstado({ tipo: 'ok', datos: resultado.datos.data });
    router.refresh();
  }

  const datos = estado.tipo === 'ok' ? estado.datos : null;
  const ficha = datos?.ficha ?? null;
  const archivado = curso.eliminado;
  const vigencia = ficha?.publicada && hoy ? vigenciaDe(ficha, hoy) : null;

  return (
    <Seccion
      id="titulo-ficha"
      titulo="Ficha pública"
      descripcion="Lo que se muestra en el sitio web. Publicar es una autorización editorial distinta de activar el curso."
      acciones={
        datos ? (
          <div className="flex flex-wrap gap-2">
            {ficha?.publicada ? (
              <Boton variante="secundario" icono={<GlobeLock className="h-4 w-4" aria-hidden="true" />} onClick={() => { setErrorRetiro(null); setRetirando(true); }}>
                Retirar
              </Boton>
            ) : null}
            <Boton icono={<Globe className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditando('ficha')} disabled={!datos.publicable}>
              {ficha ? 'Editar y publicar' : 'Autorizar ficha'}
            </Boton>
          </div>
        ) : null
      }
    >
      {estado.tipo === 'cargando' ? <p className="py-6 text-center text-sm text-panel-muted" aria-busy="true">Cargando la ficha…</p> : null}
      {estado.tipo === 'error' ? (
        <Alerta tipo="error">
          {estado.texto}{' '}
          <button type="button" onClick={() => { setEstado({ tipo: 'cargando' }); cargar(); }} className="font-semibold underline">Reintentar</button>
        </Alerta>
      ) : null}

      {datos && !datos.publicable ? (
        <Alerta tipo="aviso" className="mb-4">
          {archivado ? 'El curso está archivado.' : 'El curso no está activo.'} Solo se puede publicar un curso activo y no archivado.
        </Alerta>
      ) : null}

      {vigencia === 'programada' && ficha && hoy ? (
        <Alerta tipo="aviso" className="mb-4">
          <strong>Publicación programada:</strong> se mostrará desde el {fecha(ficha.vigente_desde)}. Para mostrarla hoy, cambia la fecha de inicio a {fecha(hoy)} y vuelve a publicar.
        </Alerta>
      ) : null}
      {vigencia === 'vencida' && ficha ? (
        <Alerta tipo="aviso" className="mb-4">
          <strong>Publicación vencida:</strong> dejó de mostrarse después del {fecha(ficha.vigente_hasta)}. Actualiza la vigencia y vuelve a publicar para mostrarla de nuevo.
        </Alerta>
      ) : null}
      {vigencia === 'vigente' && ficha ? (
        <p className="mb-3 text-sm text-panel-muted">Ficha autorizada y vigente hasta el {fecha(ficha.vigente_hasta)}, mientras el curso siga activo.</p>
      ) : null}

      {datos && datos.diferencias && datos.diferencias.length > 0 ? (
        <Alerta tipo="aviso" className="mb-4">
          <strong>La ficha no coincide con el curso.</strong> La web muestra lo que se autorizó; revisa y vuelve a publicar.
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-panel-muted">
                  <th className="py-1 pr-3 font-medium">Campo</th>
                  <th className="py-1 pr-3 font-medium">En la ficha</th>
                  <th className="py-1 pr-3 font-medium">Según el curso o la edición</th>
                </tr>
              </thead>
              <tbody>
                {datos.diferencias.map((d) => (
                  <tr key={d.campo} className="align-top">
                    <td className="py-1 pr-3 font-semibold">{d.etiqueta}</td>
                    <td className="py-1 pr-3">{d.ficha ?? '—'}</td>
                    <td className="py-1 pr-3">{d.sugerido ?? d.mensaje}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {datos.publicable ? (
            <button type="button" onClick={() => setEditando('curso')} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold underline">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Usar datos del curso
            </button>
          ) : null}
        </Alerta>
      ) : null}

      {datos && ficha === null ? (
        <p className="py-6 text-center text-sm text-panel-muted">
          Este curso todavía no tiene ficha pública. Al autorizarla se proponen los datos del curso{datos.sugerencias?.edicion ? ` y de su próxima edición (${datos.sugerencias.edicion.codigo})` : ''}.
        </p>
      ) : null}

      {ficha ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <Insignia color={ficha.publicada ? 'verde' : 'gris'}>{ficha.publicada ? 'Autorizada' : 'Retirada'}</Insignia>
          </div>
          {rutaRelativaStorage(ficha.imagen_url) ? (
            <div className="mb-4 overflow-hidden rounded-lg border border-panel-border bg-stone-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rutaRelativaStorage(ficha.imagen_url) ?? ''}
                alt={`Imagen referencial de ${ficha.titulo}`}
                className="h-44 w-full object-cover sm:max-w-sm"
              />
            </div>
          ) : null}
          <ListaDatos
            filas={[
              ['Título', ficha.titulo],
              ['Resumen', ficha.resumen],
              ['Imagen referencial', ficha.imagen_url ? 'Cargada' : 'Sin imagen'],
              ['Modalidad', ETIQUETAS.modalidad[ficha.modalidad as keyof typeof ETIQUETAS.modalidad] ?? ficha.modalidad],
              ['Fecha de inicio', ficha.fecha_inicio
                ? `${fecha(ficha.fecha_inicio)}${hoy && ficha.fecha_inicio <= hoy ? ' (ya no se muestra en la web ni en el chat)' : ''}`
                : '—'],
              ['Duración', ficha.duracion ?? '—'],
              ['Horario', ficha.horario ?? '—'],
              ['Certificación', ficha.certificacion ?? '—'],
              ['Temario', ficha.temario ?? '—'],
              ['Inscripción', ficha.inscripcion ?? '—'],
              ['Vigencia', `${fecha(ficha.vigente_desde)} – ${fecha(ficha.vigente_hasta)}`],
              ['Autorizada', fecha(ficha.autorizado_en)],
            ]}
          />
        </>
      ) : null}

      {datos ? (
        <>
          <Dialogo abierto={editando !== false} lado="centro" ancho="xl" titulo={ficha ? 'Editar ficha pública' : 'Autorizar ficha pública'} descripcion={`${curso.codigo} · ${curso.nombre}`} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
            {editando !== false ? (
              <FormularioFicha
                curso={curso}
                datos={datos}
                desdeCurso={editando === 'curso'}
                onOcupado={setOcupado}
                onCancelar={() => setEditando(false)}
                onExpirada={cargar}
                onActualizarParcial={(nuevo) => {
                  setEstado({ tipo: 'ok', datos: nuevo });
                }}
                onGuardado={(nuevo, mensaje) => {
                  setEditando(false);
                  mostrar('exito', mensaje);
                  setEstado({ tipo: 'ok', datos: nuevo });
                  router.refresh();
                }}
              />
            ) : null}
          </Dialogo>

          <DialogoConfirmacion
            abierto={retirando}
            titulo="¿Retirar la ficha pública?"
            texto={<p>El curso dejará de mostrarse en el sitio web. Puedes volver a autorizarla después.</p>}
            confirmar="Retirar"
            peligro
            cargando={ocupado}
            error={errorRetiro}
            onConfirmar={() => void retirar(datos.revision)}
            onCerrar={() => setRetirando(false)}
          />
        </>
      ) : null}
    </Seccion>
  );
}

const CAMPOS = ['titulo', 'resumen', 'modalidad', 'horario', 'fecha_inicio', 'duracion', 'certificacion', 'temario', 'inscripcion', 'vigente_desde', 'vigente_hasta'] as const;
type DatosFicha = Record<(typeof CAMPOS)[number], string>;

/** Campos que se pueden proponer desde el curso o la edición (los demás no tienen fuente administrativa). */
const SUGERIBLES = ['titulo', 'resumen', 'modalidad', 'horario', 'fecha_inicio', 'duracion', 'certificacion', 'inscripcion', 'vigente_desde', 'vigente_hasta'] as const;

function FormularioFicha({ curso, datos, desdeCurso = false, onGuardado, onActualizarParcial, onCancelar, onOcupado, onExpirada }: {
  curso: CursoDetalle;
  datos: PublicacionCurso;
  /** Abierto con «Usar datos del curso»: los campos con diferencias toman el valor propuesto. */
  desdeCurso?: boolean;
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
  const sugerencias: SugerenciasFicha | undefined = datos.sugerencias;
  // Ficha nueva: se parte de lo que propone Laravel (curso + próxima edición). Ficha existente: se conservan sus valores,
  // salvo con «Usar datos del curso», que toma lo propuesto solo en los campos con diferencias.
  const conDiferencia = new Set(desdeCurso ? (datos.diferencias ?? []).map((d) => d.campo) : []);
  const propuesto = (campo: (typeof SUGERIBLES)[number]): string => {
    if (!sugerencias) return '';
    if (campo === 'fecha_inicio') return sugerencias.fecha_inicio ?? '';
    return sugerencias[campo] ?? '';
  };
  const [sugeridos] = useState<Set<string>>(() => {
    const lista = new Set<string>();
    for (const campo of SUGERIBLES) {
      const usar = ficha === null || conDiferencia.has(campo) || (campo === 'vigente_hasta' && conDiferencia.has('vigencia'));
      if (usar && propuesto(campo) !== '') lista.add(campo);
    }
    return lista;
  });
  const valorInicial = (campo: (typeof SUGERIBLES)[number], actual: string | null | undefined, porDefecto: string): string =>
    sugeridos.has(campo) ? propuesto(campo) : (actual ?? porDefecto);
  const [valores, setValores] = useState<DatosFicha>({
    titulo: valorInicial('titulo', ficha?.titulo, curso.nombre),
    resumen: valorInicial('resumen', ficha?.resumen, ''),
    modalidad: valorInicial('modalidad', ficha?.modalidad, curso.modalidad),
    horario: valorInicial('horario', ficha?.horario, curso.horario ?? ''),
    fecha_inicio: valorInicial('fecha_inicio', ficha?.fecha_inicio, ''),
    duracion: valorInicial('duracion', ficha?.duracion, ''),
    certificacion: valorInicial('certificacion', ficha?.certificacion, ''),
    temario: ficha?.temario ?? '',
    inscripcion: valorInicial('inscripcion', ficha?.inscripcion, ''),
    vigente_desde: valorInicial('vigente_desde', ficha?.vigente_desde, hoy),
    vigente_hasta: valorInicial('vigente_hasta', ficha?.vigente_hasta, sumarDias(hoy, VIGENCIA_SUGERIDA_DIAS)),
  });
  const ayudaSugerida = (campo: string, ayuda?: string) =>
    sugeridos.has(campo) ? `Sugerido desde el curso o la edición: revísalo.${ayuda ? ` ${ayuda}` : ''}` : ayuda;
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
      {sugeridos.size > 0 ? (
        <Alerta tipo="info">
          Algunos campos se completaron con los datos del curso{sugerencias?.edicion ? ` y de su próxima edición (${sugerencias.edicion.codigo})` : ''}. Nada se publica hasta que lo revises y confirmes.
        </Alerta>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Título público" value={valores.titulo} onChange={cambiar('titulo')} error={err('titulo')} ayuda={ayudaSugerida('titulo')} required maxLength={120} className="sm:col-span-2" />
        <CampoArea etiqueta="Resumen" value={valores.resumen} onChange={cambiar('resumen')} error={err('resumen')} ayuda={ayudaSugerida('resumen')} required rows={3} maxLength={500} className="sm:col-span-2" />
        <CampoSeleccion etiqueta="Modalidad" value={valores.modalidad} onChange={cambiar('modalidad')} error={err('modalidad')} ayuda={ayudaSugerida('modalidad')} opciones={ETIQUETAS.modalidad} />
        <Campo etiqueta="Horario (opcional)" value={valores.horario} onChange={cambiar('horario')} error={err('horario')} ayuda={ayudaSugerida('horario')} maxLength={200} />
        <Campo
          etiqueta="Fecha de inicio (opcional)"
          type="date"
          min={sumarDias(hoy, 1)}
          ayuda={ayudaSugerida('fecha_inicio', 'Desde mañana. Si el curso ya empezó, déjala vacía o indica la próxima fecha.')}
          value={valores.fecha_inicio}
          onChange={cambiar('fecha_inicio')}
          error={err('fecha_inicio')}
        />
        <Campo etiqueta="Duración (opcional)" value={valores.duracion} onChange={cambiar('duracion')} error={err('duracion')} ayuda={ayudaSugerida('duracion')} maxLength={120} placeholder="Ej. 24 horas · 4 semanas" />
        <Campo etiqueta="Certificación (opcional)" value={valores.certificacion} onChange={cambiar('certificacion')} error={err('certificacion')} ayuda={ayudaSugerida('certificacion')} maxLength={200} placeholder="Ej. Certificado físico y digital" className="sm:col-span-2" />
        <CampoArea etiqueta="Temario / lo que aprenderás (opcional)" value={valores.temario} onChange={cambiar('temario')} error={err('temario')} rows={4} maxLength={1500} placeholder="Escribe un tema o requisito por línea" className="sm:col-span-2" />
        <Campo etiqueta="Cómo inscribirse (opcional)" value={valores.inscripcion} onChange={cambiar('inscripcion')} error={err('inscripcion')} ayuda={ayudaSugerida('inscripcion')} maxLength={400} className="sm:col-span-2" />
        <Campo etiqueta="Vigente desde" type="date" value={valores.vigente_desde} onChange={cambiar('vigente_desde')} error={err('vigente_desde')} required />
        <Campo
          etiqueta="Vigente hasta"
          type="date"
          value={valores.vigente_hasta}
          onChange={cambiar('vigente_hasta')}
          error={err('vigente_hasta')}
          ayuda={sugeridos.has('vigente_hasta') && sugerencias?.edicion ? 'Sugerido: hasta el inicio de la próxima edición, cuando cierran las inscripciones.' : undefined}
          required
        />
      </div>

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
            <Boton
              variante="secundario"
              type="button"
              icono={<ImagePlus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => inputImagen.current?.click()}
              disabled={guardando}
            >
              {vistaPrevia ? 'Cambiar imagen' : 'Subir imagen'}
            </Boton>
            {vistaPrevia ? (
              <Boton
                variante="fantasma"
                type="button"
                icono={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                onClick={alQuitarImagen}
                disabled={guardando}
              >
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
        {errorImagen || err('imagen') ? (
          <p className="mt-2 text-sm text-estado-error">{errorImagen ?? err('imagen')}</p>
        ) : null}
      </div>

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
