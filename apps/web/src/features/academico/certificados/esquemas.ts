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

/** Anular un certificado (`POST …/anular`, campo `motivo`). */
export const esquemaAnulacion = z.object({ motivo });

/** Emitir con excepción una matrícula que no cumple los requisitos (`POST …/certificado`, campo `motivo_excepcion`). */
export const esquemaExcepcion = z.object({ motivo_excepcion: motivo });
