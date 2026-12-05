import { z } from 'zod';
import { esTextoSeguro } from '@/lib/panel/validacion';

/** Límites de Laravel para las aprobaciones internas. */
export const LIMITES_APROBACION = { titulo: { min: 3, max: 255 }, descripcion: 5000, referencia: 255, comentario: 2000, comentarioDecision: 1000, motivo: { min: 3, max: 1000 } } as const;
const L = LIMITES_APROBACION;

const opcional = (max: number, nombre: string, multilinea = false) =>
  z
    .string()
    .trim()
    .max(max, `${nombre} admite hasta ${max} caracteres.`)
    .refine((v) => v === '' || esTextoSeguro(v, multilinea), `${nombre} contiene caracteres no permitidos.`);

const titulo = z
  .string()
  .trim()
  .min(L.titulo.min, `El título debe tener al menos ${L.titulo.min} caracteres.`)
  .max(L.titulo.max, `El título admite hasta ${L.titulo.max} caracteres.`)
  .refine((v) => esTextoSeguro(v), 'El título contiene caracteres no permitidos.');

/** Nueva solicitud (`POST compartido/aprobaciones`). */
export const esquemaSolicitud = z.object({
  titulo,
  tipo: z.string().min(1, 'Elige el tipo de solicitud.'),
  descripcion: opcional(L.descripcion, 'La descripción', true),
  referencia: opcional(L.referencia, 'La referencia'),
});

/** Edición de una pendiente (`PUT compartido/aprobaciones/{id}`): el tipo no cambia; suma el comentario. */
export const esquemaEdicionSolicitud = esquemaSolicitud.omit({ tipo: true }).extend({ comentario: opcional(L.comentario, 'El comentario', true) });

/** Aprobar (`POST …/aprobar`): comentario opcional. */
export const esquemaAprobar = z.object({ comentario: opcional(L.comentarioDecision, 'El comentario', true) });

/** Rechazar o reabrir (`POST …/rechazar|reabrir`): motivo obligatorio. */
export const esquemaMotivoAprobacion = z.object({
  motivo: z
    .string()
    .trim()
    .min(L.motivo.min, `El motivo debe tener entre ${L.motivo.min} y ${L.motivo.max} caracteres.`)
    .max(L.motivo.max, `El motivo debe tener entre ${L.motivo.min} y ${L.motivo.max} caracteres.`)
    .refine((v) => esTextoSeguro(v, true), 'El motivo contiene caracteres no permitidos.'),
});

/** Campos opcionales vacíos viajan como null (Laravel los guarda así). */
export const nulo = (v: string): string | null => (v.trim() === '' ? null : v.trim());
