/**
 * Esquemas de las páginas de acceso (`/api/bff/auth/*`). Solo adelantan el error: Laravel vuelve a validar todo y
 * aplica `PasswordPolicy`. Los campos usan los nombres de Laravel para que sus errores 422 caigan en el mismo campo.
 */
import { z } from 'zod';
import { esCodigo2faValido, esCorreoValido, esSoloLetras, validarClavePolitica } from '@/lib/panel/validacion';

const correo = z.string().trim().max(255, 'Hasta 255 caracteres.').refine(esCorreoValido, 'Ingresa un correo electrónico válido.');

/** Contraseña nueva que cumple la política y coincide con su confirmación. */
const conClaveNueva = <T extends { password: string; password_confirmation: string }>(d: T, ctx: z.RefinementCtx) => {
  const error = validarClavePolitica(d.password);
  if (error) ctx.addIssue({ code: 'custom', path: ['password'], message: error });
  if (d.password !== d.password_confirmation) {
    ctx.addIssue({ code: 'custom', path: ['password_confirmation'], message: 'La confirmación de la contraseña no coincide.' });
  }
};

/** Inicio de sesión. El código 2FA solo se exige cuando Laravel lo pidió (`2fa_requerido`). */
export function crearEsquemaLogin(requiere2fa: boolean) {
  return z
    .object({
      email: correo,
      password: z.string().min(1, 'Ingresa tu contraseña.').max(1024),
      codigo_2fa: z.string().trim().max(32),
    })
    .superRefine((d, ctx) => {
      if (!requiere2fa) return;
      if (d.codigo_2fa === '') {
        ctx.addIssue({ code: 'custom', path: ['codigo_2fa'], message: 'Ingresa el código de verificación de 6 dígitos o uno de recuperación.' });
      } else if (!esCodigo2faValido(d.codigo_2fa)) {
        ctx.addIssue({ code: 'custom', path: ['codigo_2fa'], message: 'El código solo puede contener letras, números y guiones (6 a 32 caracteres).' });
      }
    });
}

export type DatosLogin = z.infer<ReturnType<typeof crearEsquemaLogin>>;

export function cuerpoLogin(d: DatosLogin): Record<string, string> {
  const codigo = d.codigo_2fa.trim();
  return { email: d.email.trim(), password: d.password, ...(codigo !== '' ? { codigo_2fa: codigo } : {}) };
}

export const esquemaRegistro = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Escribe tu nombre completo (mínimo 2 caracteres).')
      .max(120, 'Hasta 120 caracteres.')
      .refine(esSoloLetras, 'El nombre solo puede contener letras y espacios.'),
    email: correo,
    password: z.string().max(72, 'Hasta 72 caracteres.'),
    password_confirmation: z.string().max(72, 'Hasta 72 caracteres.'),
    terms: z.boolean().refine((v) => v, 'Debes aceptar el aviso de privacidad para crear tu cuenta.'),
  })
  .superRefine(conClaveNueva);

export type DatosRegistro = z.infer<typeof esquemaRegistro>;

/** Laravel espera `terms` como texto «1» (regla `accepted`). */
export const cuerpoRegistro = (d: DatosRegistro) => ({
  name: d.name.trim(),
  email: d.email.trim(),
  password: d.password,
  password_confirmation: d.password_confirmation,
  terms: d.terms ? '1' : '',
});

export const esquemaRecuperar = z.object({ email: correo });

export const esquemaRestablecer = z
  .object({ password: z.string().max(72, 'Hasta 72 caracteres.'), password_confirmation: z.string().max(72, 'Hasta 72 caracteres.') })
  .superRefine(conClaveNueva);
