import { z } from 'zod';
import { LONGITUD } from '@/lib/panel/reglas';
import { esTextoSeguro } from '@/lib/panel/validacion';

const { min, max } = LONGITUD.motivoCertificado;

/** Motivo escrito: Laravel vuelve a validar; esto solo adelanta el error para no hacer el viaje. */
const motivo = z
  .string()
  .trim()
  .min(min, `Indica un motivo de entre ${min} y ${max} caracteres.`)
  .max(max, `Indica un motivo de entre ${min} y ${max} caracteres.`)
  .refine((v) => esTextoSeguro(v, true), 'El motivo contiene caracteres no permitidos.');

/** Anular un certificado (`POST …/anular`, campo `motivo`, opcional). */
export const esquemaAnulacion = z.object({
  // Vacío vale; si se escribe algo, rigen las mismas reglas (y sus mismos mensajes) que en la excepción.
  motivo: z
    .string()
    .trim()
    .superRefine((valor, ctx) => {
      const r = valor === '' ? null : motivo.safeParse(valor);
      if (r && !r.success) ctx.addIssue({ code: z.ZodIssueCode.custom, message: r.error.issues[0]?.message ?? 'Motivo no válido.' });
    }),
});

/** Emitir con excepción una matrícula que no cumple los requisitos (`POST …/certificado`, campo `motivo_excepcion`). */
export const esquemaExcepcion = z.object({ motivo_excepcion: motivo });
