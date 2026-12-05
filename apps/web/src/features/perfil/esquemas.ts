/**
 * Esquemas de «Mi perfil» (`compartido/perfil*`). Solo adelantan el error: Laravel vuelve a validar todo.
 * Los campos usan los nombres de Laravel para que sus errores 422 caigan en el mismo campo.
 */
import { z } from 'zod';
import {
  esCorreoValido,
  esSoloLetras,
  validarClavePolitica,
} from '@/lib/panel/validacion';

const MENSAJE_CLAVE_ACTUAL = 'Escribe tu contraseña actual para continuar.';

/**
 * Datos de la cuenta. La contraseña actual solo se exige al cambiar el correo o la contraseña (como en Laravel), así
 * que el esquema depende del correo guardado.
 */
export function crearEsquemaCuenta(correoGuardado: string) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'El nombre debe tener al menos 2 caracteres.')
        .max(120, 'Hasta 120 caracteres.')
        .refine(esSoloLetras, 'El nombre solo puede contener letras y espacios.'),
      email: z.string().trim().max(255, 'Hasta 255 caracteres.').refine(esCorreoValido, 'Ingresa un correo electrónico válido.'),
      password: z.string().max(72, 'Hasta 72 caracteres.'),
      password_confirmation: z.string().max(72, 'Hasta 72 caracteres.'),
      current_password: z.string().max(1024),
    })
    .superRefine((d, ctx) => {
      if (d.password !== '') {
        const error = validarClavePolitica(d.password);
        if (error) ctx.addIssue({ code: 'custom', path: ['password'], message: error });
        if (d.password !== d.password_confirmation) {
          ctx.addIssue({ code: 'custom', path: ['password_confirmation'], message: 'La confirmación de la contraseña no coincide.' });
        }
      }
      if (cambiaCredenciales(d, correoGuardado) && d.current_password === '') {
        ctx.addIssue({ code: 'custom', path: ['current_password'], message: 'Escribe tu contraseña actual para cambiar el correo o la contraseña.' });
      }
    });
}

export type DatosCuenta = z.infer<ReturnType<typeof crearEsquemaCuenta>>;

/** ¿El cambio toca el correo o la contraseña? Entonces Laravel pide la contraseña actual. */
export const cambiaCredenciales = (d: Pick<DatosCuenta, 'email' | 'password'>, correoGuardado: string) =>
  d.email.trim().toLowerCase() !== correoGuardado.toLowerCase() || d.password !== '';

/** Cuerpo de `PUT compartido/perfil`: la contraseña y la actual viajan solo si se escribieron. */
export function cuerpoCuenta(d: DatosCuenta): Record<string, string> {
  return {
    name: d.name.trim(),
    email: d.email.trim(),
    ...(d.password !== '' ? { password: d.password, password_confirmation: d.password_confirmation } : {}),
    ...(d.current_password !== '' ? { current_password: d.current_password } : {}),
  };
}

/** Confirmar con la contraseña actual (cerrar sesiones). */
export const esquemaClaveActual = z.object({ current_password: z.string().min(1, MENSAJE_CLAVE_ACTUAL).max(1024) });
