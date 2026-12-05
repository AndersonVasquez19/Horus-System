import { z } from 'zod';
import { SUSPENSION_DIAS } from '@/lib/panel/reglas';

const { min, max } = SUSPENSION_DIAS;
const mensajeDias = `Indica un número entero de días entre ${min} y ${max}.`;

/**
 * Suspender una cuenta (`POST compartido/usuarios/{id}/suspender`): `dias` entero en rango y `motivo` opcional sin
 * `<` ni `>`, como exige Laravel. Los días viajan como texto del campo y se convierten al enviar (`cuerpoSuspension`).
 */
export const esquemaSuspension = z.object({
  dias: z
    .string()
    .trim()
    .regex(/^\d+$/, mensajeDias)
    .refine((v) => Number(v) >= min && Number(v) <= max, mensajeDias),
  motivo: z
    .string()
    .trim()
    .max(255, 'El motivo admite hasta 255 caracteres.')
    .refine((v) => !/[<>]/.test(v), 'El motivo no puede contener los caracteres < ni >.'),
});

export type DatosSuspension = z.infer<typeof esquemaSuspension>;

/** Cuerpo de la petición: `motivo` solo si se escribió (su ausencia es «sin motivo»). */
export function cuerpoSuspension(d: DatosSuspension): { dias: number; motivo?: string } {
  const motivo = d.motivo.trim();
  return { dias: Number(d.dias.trim()), ...(motivo !== '' ? { motivo } : {}) };
}
