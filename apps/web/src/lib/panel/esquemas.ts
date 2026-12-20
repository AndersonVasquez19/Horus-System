/**
 * Esquemas Zod de los formularios de entidad del panel (estudiante, curso, usuario, rol).
 *
 * Solo ayudan a la persona antes de enviar: Laravel sigue siendo la autoridad y vuelve a validar todo. Por eso aquí solo
 * se reflejan reglas alineadas con los Form Requests y `App\Rules\*` del servidor.
 *
 * Los nombres de los campos son los que usa Laravel (`name`, `password`, `permissions`…), porque `useFormularioPanel`
 * enlaza el error del servidor con el campo por ese nombre.
 *
 * Módulo puro (sin React ni imports locales de UI) para poder probarlo con `node --test`.
 */
import { z } from 'zod';

/** Límites numéricos de dominio alineados con los Form Requests de Laravel. */
export const LIMITE_ENTERO = 2147483647;
export const LIMITE_DURACION_HORAS = 2000;
export const LIMITE_PRECIO = 99999999.99;

const esSoloLetras = (v: string) => /^[\p{L}\s'\-.]+$/u.test(v) && /\p{L}/u.test(v);
const esNombreRol = (v: string) => /^[\p{L}\s_-]+$/u.test(v) && /\p{L}/u.test(v);
const esCorreoValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const esTextoSeguro = (v: string, multilinea = false) =>
  !/[<>]/.test(v) && !(multilinea ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/).test(v);
const esFechaCalendarioValida = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const a = Number(m[1]);
  const mes = Number(m[2]);
  const d = Number(m[3]);
  if (mes < 1 || mes > 12 || d < 1 || d > 31) return false;
  const f = new Date(Date.UTC(a, mes - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === mes - 1 && f.getUTCDate() === d;
};
const validarClavePolitica = (clave: string): string | null => {
  if (clave.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (clave.length > 72) return 'La contraseña no puede superar los 72 caracteres.';
  if (!/[a-z]/.test(clave) || !/[A-Z]/.test(clave) || !/\d/.test(clave)) {
    return 'La contraseña debe incluir mayúsculas, minúsculas y al menos un número.';
  }
  return null;
};

const texto = (max: number) => z.string().trim().max(max, `Hasta ${max} caracteres.`);
const obligatorio = (mensaje: string, max: number) => z.string().trim().min(1, mensaje).max(max, `Hasta ${max} caracteres.`);

/** Entero positivo escrito como texto, dentro de un rango acotado. */
const enteroEnRango = (mensaje: string, max: number, mensajeMax?: string) =>
  z
    .string()
    .trim()
    .min(1, mensaje)
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max, mensajeMax ?? `Escribe un número entero entre 1 y ${max}.`);

export const FECHA_NACIMIENTO_MINIMA = '1920-01-01';
export const FECHA_NACIMIENTO_MAXIMA = '2010-12-31';

export const esquemaEstudiante = z.object({
  dni: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El DNI debe tener 8 dígitos.')
    .refine((v) => v !== '00000000', 'El DNI ingresado no es válido.'),
  nombres: obligatorio('Indica los nombres.', 100)
    .min(2, 'Al menos 2 caracteres.')
    .refine(esSoloLetras, 'Solo letras y espacios.'),
  apellidos: obligatorio('Indica los apellidos.', 100)
    .min(2, 'Al menos 2 caracteres.')
    .refine(esSoloLetras, 'Solo letras y espacios.'),
  email: texto(150).refine((v) => v === '' || esCorreoValido(v), 'Escribe un correo válido.'),
  telefono: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]+/g, ''))
    .refine((v) => v === '' || /^9\d{8}$/.test(v), 'El teléfono debe tener 9 dígitos e iniciar con 9.'),
  fecha_nacimiento: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (esFechaCalendarioValida(v) && v >= FECHA_NACIMIENTO_MINIMA && v <= FECHA_NACIMIENTO_MAXIMA),
      'La fecha de nacimiento debe ser una fecha válida entre 1920 y el año 2010.',
    ),
  direccion: texto(255).refine((v) => esTextoSeguro(v), 'Contiene caracteres no permitidos.'),
  estado: z.enum(['activo', 'inactivo']),
});
export type DatosEstudiante = z.infer<typeof esquemaEstudiante>;

/** Alta de estudiante: igual que la edición, pero el teléfono es obligatorio (al editar sigue siendo opcional, por los registros antiguos). */
export const esquemaEstudianteAlta = esquemaEstudiante.superRefine((datos, ctx) => {
  if (datos.telefono === '') ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['telefono'], message: 'Indica el teléfono (9 dígitos, inicia con 9).' });
});

export const esquemaCurso = z.object({
  codigo: obligatorio('Indica el código.', 20)
    .min(2, 'El código debe tener al menos 2 caracteres.')
    .refine((v) => /^[A-Za-z0-9_-]+$/.test(v), 'Solo letras, números, guiones y guion bajo.'),
  nombre: obligatorio('Indica el nombre.', 150)
    .min(3, 'El nombre debe tener al menos 3 caracteres.')
    .refine((v) => esTextoSeguro(v), 'Contiene caracteres no permitidos.'),
  descripcion: obligatorio('Indica la descripción.', 5000)
    .min(10, 'La descripción debe tener al menos 10 caracteres.')
    .refine((v) => esTextoSeguro(v, true), 'Contiene caracteres no permitidos.'),
  categoria: z.enum(['tecnologia', 'educacion', 'salud', 'gestion', 'otros']),
  modalidad: z.enum(['presencial', 'semipresencial', 'virtual', 'hibrido']),
  estado: z.enum(['activo', 'inactivo', 'archivado']),
  horario: obligatorio('Indica el horario.', 100)
    .min(3, 'El horario debe tener al menos 3 caracteres.')
    .refine((v) => esTextoSeguro(v), 'Contiene caracteres no permitidos.'),
  duracion_horas: enteroEnRango(
    'Indica la duración en horas.',
    LIMITE_DURACION_HORAS,
    `Escribe un número entero entre 1 y ${LIMITE_DURACION_HORAS}.`,
  ),
  precio: z
    .string()
    .trim()
    .transform((v) => v.replace(',', '.'))
    .refine((v) => v.length > 0, 'Indica el precio.')
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= LIMITE_PRECIO, `Precio válido: hasta 2 decimales y como máximo ${LIMITE_PRECIO}.`),
});
export type DatosCurso = z.infer<typeof esquemaCurso>;

/**
 * Usuario. Al crear, la contraseña es obligatoria; al editar es opcional (vacía = conservar la actual). Si se escribe,
 * debe cumplir la política de seguridad y coincidir con su confirmación.
 */
export function crearEsquemaUsuario(edicion: boolean) {
  return z
    .object({
      name: obligatorio('Indica el nombre.', 120)
        .min(2, 'Al menos 2 caracteres.')
        .refine(esSoloLetras, 'El nombre solo puede contener letras y espacios.'),
      email: obligatorio('Indica el correo.', 255).refine(esCorreoValido, 'Escribe un correo válido.'),
      password: z.string().max(72, 'Hasta 72 caracteres.'),
      password_confirmation: z.string().max(72, 'Hasta 72 caracteres.'),
      temporal: z.boolean(),
      roles: z.array(z.string()),
    })
    .superRefine((datos, contexto) => {
      if (!edicion && datos.password === '') {
        contexto.addIssue({ code: 'custom', path: ['password'], message: 'Indica una contraseña.' });
        return;
      }
      if (datos.password !== '') {
        const errorClave = validarClavePolitica(datos.password);
        if (errorClave) {
          contexto.addIssue({ code: 'custom', path: ['password'], message: errorClave });
        }
        if (datos.password !== datos.password_confirmation) {
          contexto.addIssue({ code: 'custom', path: ['password_confirmation'], message: 'Las contraseñas no coinciden.' });
        }
      }
    });
}
export type DatosUsuario = z.infer<ReturnType<typeof crearEsquemaUsuario>>;

export const esquemaRol = z.object({
  name: obligatorio('Indica el nombre del rol.', 100)
    .min(2, 'Al menos 2 caracteres.')
    .refine(esNombreRol, 'El nombre del rol solo puede contener letras, espacios, guiones o guion bajo.'),
  permissions: z.array(z.string()),
});
export type DatosRol = z.infer<typeof esquemaRol>;

/** Cuerpo del estudiante para Laravel: los opcionales vacíos viajan como `null` (sus Form Requests los declaran `nullable`). */
export function cuerpoEstudiante(datos: DatosEstudiante): Record<string, string | null> {
  return Object.fromEntries(Object.entries(datos).map(([campo, valor]) => [campo, valor === '' ? null : valor]));
}

/**
 * Cuerpo del usuario para Laravel. Las contraseñas solo viajan al crear o si se escribió una nueva; `roles` solo si
 * quien actúa puede asignarlos (su ausencia no significa «quitar todos»).
 */
export function cuerpoUsuario(datos: DatosUsuario, opciones: { edicion: boolean; puedeAsignarRoles: boolean }): Record<string, unknown> {
  const cuerpo: Record<string, unknown> = { name: datos.name, email: datos.email };
  if (datos.password !== '' || !opciones.edicion) {
    cuerpo.password = datos.password;
    cuerpo.password_confirmation = datos.password_confirmation;
    cuerpo.temporal = datos.temporal;
  }
  if (opciones.puedeAsignarRoles) cuerpo.roles = datos.roles;
  return cuerpo;
}
