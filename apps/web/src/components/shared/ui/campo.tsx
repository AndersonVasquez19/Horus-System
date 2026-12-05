'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { tamanoLegible } from '@/lib/panel/captura';
import { aplicarFiltroEntrada, type FiltroEntrada } from '@/lib/panel/validacion';
/** Control de formulario del panel: mismo aspecto que `Input` de shadcn. */
export const CONTROL =
  'block w-full rounded-control border bg-card px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color] duration-150 placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60';

/**
 * El error de un campo deja de mostrarse en cuanto la persona lo edita y reaparece si el servidor lo
 * vuelve a devolver tras un nuevo envío del formulario.
 */
function useErrorVigente<T extends HTMLElement>(error: string | undefined) {
  const ref = useRef<T>(null);
  /** Hubo un envío del formulario y aún no se enfocó el primer campo con error. */
  const enviado = useRef(false);
  const [descartado, setDescartado] = useState<string | undefined>(undefined);
  useEffect(() => {
    const formulario = ref.current?.closest('form');
    if (!formulario) return undefined;
    const reiniciar = () => {
      enviado.current = true;
      setDescartado(undefined);
    };
    formulario.addEventListener('submit', reiniciar);
    return () => formulario.removeEventListener('submit', reiniciar);
  }, []);

  const visible = error && error !== descartado ? error : undefined;

  // Tras un envío fallido (validación local o 422), el foco va al primer campo inválido del formulario.
  useEffect(() => {
    if (!visible || !enviado.current) return;
    enviado.current = false;
    const formulario = ref.current?.closest('form');
    const control = ref.current?.querySelector<HTMLElement>('input, select, textarea');
    if (formulario && control && formulario.querySelector('[aria-invalid="true"]') === control) control.focus();
  }, [visible]);

  return { ref, error: visible, descartar: () => setDescartado(error) };
}

/** Etiqueta con marca visual de obligatorio (el control ya expone `required` a los lectores de pantalla). */
function EtiquetaCampo({ id, texto, requerido }: { id: string; texto: string; requerido?: boolean }) {
  return (
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
      {texto}
      {requerido ? <span aria-hidden="true" className="ml-0.5 text-danger-fg">*</span> : null}
    </label>
  );
}

/** Error de campo anunciado al aparecer (`role="alert"`) y enlazado al control con `aria-describedby`. */
function ErrorCampo({ id, texto }: { id: string; texto: string }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-danger-fg">
      {texto}
    </p>
  );
}

interface CampoProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  /** Contenido a la derecha del campo (p. ej. botón para mostrar la contraseña). */
  accesorio?: ReactNode;
  /** Filtro de entrada en vivo para bloquear caracteres indebidos al escribir o pegar. */
  filtro?: FiltroEntrada;
}

/** Campo de formulario accesible: etiqueta asociada, error anunciado y descrito con `aria-describedby`. */
export function Campo({ etiqueta, error: errorServidor, ayuda, accesorio, filtro, className = '', onChange, ...resto }: CampoProps) {
  const id = useId();
  const { ref, error, descartar } = useErrorVigente<HTMLDivElement>(errorServidor);
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ') || undefined;

  return (
    <div ref={ref} className={className}>
      <EtiquetaCampo id={id} texto={etiqueta} requerido={resto.required} />
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={descritoPor}
          className={`${CONTROL} ${
            error ? 'border-danger-solid' : 'border-input'
          } ${accesorio ? 'pr-11' : ''}`}
          {...resto}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            if (filtro) {
              const filtrado = aplicarFiltroEntrada(e.target.value, filtro);
              if (filtrado !== e.target.value) e.target.value = filtrado;
            }
            descartar();
            onChange?.(e);
          }}
        />
        {accesorio ? <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{accesorio}</div> : null}
      </div>
      {ayuda ? (
        <p id={idAyuda} className="mt-1.5 text-xs text-muted-foreground">
          {ayuda}
        </p>
      ) : null}
      {error ? <ErrorCampo id={idError} texto={error} /> : null}
    </div>
  );
}

/** Política de contraseñas (la aplica Laravel con `PasswordPolicy`; aquí solo se explica). */
export const AYUDA_CLAVE = 'Al menos 10 caracteres, con mayúsculas, minúsculas y un número.';

interface CampoClaveProps extends Omit<CampoProps, 'type' | 'accesorio'> {
  /** Muestra la ayuda de la política de contraseñas si no se da una `ayuda` propia. */
  politica?: boolean;
}

/** Campo de contraseña con botón para mostrar u ocultar lo escrito. */
export function CampoClave({ politica = false, ayuda, ...resto }: CampoClaveProps) {
  const [visible, setVisible] = useState(false);
  return (
    <Campo
      {...resto}
      type={visible ? 'text' : 'password'}
      ayuda={ayuda ?? (politica ? AYUDA_CLAVE : undefined)}
      accesorio={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          className="inline-flex size-8 items-center justify-center rounded-control text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      }
    />
  );
}

interface CampoArchivoProps {
  etiqueta: string;
  /** Valor del atributo `accept`. */
  accept: string;
  /** Avisa con el archivo elegido o `null` si se quitó. La validación la hace quien lo usa. */
  onArchivo: (archivo: File | null) => void;
  error?: string;
  ayuda?: string;
  requerido?: boolean;
  className?: string;
}

/**
 * Campo de archivo con el botón «Elegir» estilizado (sigue siendo el `<input type="file">` nativo, con su teclado),
 * nombre y tamaño del archivo elegido y vista previa si es una imagen.
 */
export function CampoArchivo({ etiqueta, accept, onArchivo, error, ayuda, requerido = false, className = '' }: CampoArchivoProps) {
  const id = useId();
  const [archivo, setArchivo] = useState<File | null>(null);
  const { ref, error: errorVisible, descartar } = useErrorVigente<HTMLDivElement>(error);
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [ayuda ? idAyuda : null, errorVisible ? idError : null].filter(Boolean).join(' ') || undefined;

  // La URL de la vista previa se crea al elegir la imagen y se libera al cambiarla o al cerrar.
  const vista = useMemo(() => (archivo !== null && archivo.type.startsWith('image/') ? URL.createObjectURL(archivo) : null), [archivo]);
  useEffect(() => {
    return () => {
      if (vista !== null) URL.revokeObjectURL(vista);
    };
  }, [vista]);

  return (
    <div ref={ref} className={className}>
      <EtiquetaCampo id={id} texto={etiqueta} requerido={requerido} />
      <input
        id={id}
        type="file"
        accept={accept}
        required={requerido}
        aria-invalid={errorVisible ? true : undefined}
        aria-describedby={descritoPor}
        onChange={(e) => {
          descartar();
          const elegido = e.target.files?.[0] ?? null;
          setArchivo(elegido);
          onArchivo(elegido);
        }}
        className={`block w-full rounded-control border bg-card p-1 text-sm text-foreground shadow-xs file:mr-3 file:cursor-pointer file:rounded-control file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary hover:file:bg-primary-soft/70 ${
          errorVisible ? 'border-danger-solid' : 'border-input'
        }`}
      />
      {archivo !== null ? (
        <div className="mt-2 flex items-center gap-3 rounded-control border border-border bg-muted p-2">
          {vista !== null ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no admite optimización de next/image
            <img src={vista} alt="Vista previa del archivo elegido" className="size-14 shrink-0 rounded-control object-cover" />
          ) : null}
          <p className="min-w-0 text-sm text-foreground">
            <span className="block truncate font-medium">{archivo.name}</span>
            <span className="text-xs text-muted-foreground">{tamanoLegible(archivo.size)}</span>
          </p>
        </div>
      ) : null}
      {ayuda ? <p id={idAyuda} className="mt-1.5 text-xs text-muted-foreground">{ayuda}</p> : null}
      {errorVisible ? <ErrorCampo id={idError} texto={errorVisible} /> : null}
    </div>
  );
}

interface CampoSeleccionProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  etiqueta: string;
  opciones: Record<string, string>;
  error?: string;
  ayuda?: string;
}

/** Lista desplegable con la misma estructura accesible que `Campo`. */
export function CampoSeleccion({ etiqueta, opciones, error: errorServidor, ayuda, className = '', onChange, ...resto }: CampoSeleccionProps) {
  const id = useId();
  const { ref, error, descartar } = useErrorVigente<HTMLDivElement>(errorServidor);
  const descritoPor = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div ref={ref} className={className}>
      <EtiquetaCampo id={id} texto={etiqueta} requerido={resto.required} />
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor}
        className={`${CONTROL} ${
          error ? 'border-danger-solid' : 'border-input'
        }`}
        {...resto}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => {
          descartar();
          onChange?.(e);
        }}
      >
        {Object.entries(opciones).map(([clave, texto]) => (
          <option key={clave} value={clave}>{texto}</option>
        ))}
      </select>
      {ayuda ? <p id={`${id}-ayuda`} className="mt-1.5 text-xs text-muted-foreground">{ayuda}</p> : null}
      {error ? <ErrorCampo id={`${id}-error`} texto={error} /> : null}
    </div>
  );
}

interface CampoAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  etiqueta: string;
  error?: string;
  ayuda?: string;
}

/** Texto largo con la misma estructura accesible que `Campo`. */
export function CampoArea({ etiqueta, error: errorServidor, ayuda, className = '', onChange, ...resto }: CampoAreaProps) {
  const id = useId();
  const { ref, error, descartar } = useErrorVigente<HTMLDivElement>(errorServidor);
  const descritoPor = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div ref={ref} className={className}>
      <EtiquetaCampo id={id} texto={etiqueta} requerido={resto.required} />
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor}
        className={`${CONTROL} ${
          error ? 'border-danger-solid' : 'border-input'
        }`}
        {...resto}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
          descartar();
          onChange?.(e);
        }}
      />
      {ayuda ? <p id={`${id}-ayuda`} className="mt-1.5 text-xs text-muted-foreground">{ayuda}</p> : null}
      {error ? <ErrorCampo id={`${id}-error`} texto={error} /> : null}
    </div>
  );
}
