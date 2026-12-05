/**
 * Esquemas de «Mi perfil» (`compartido/perfil*`). Solo adelantan el error: Laravel vuelve a validar todo.
 * Los campos usan los nombres de Laravel para que sus errores 422 caigan en el mismo campo.
 */
import { z } from 'zod';
import type { PreferenciasNotificacion } from '@/features/notificaciones/tipos';
import {
  esCodigo2faValido,
  esCodigoTotpValido,
  esCorreoValido,
  esSoloLetras,
  esTelefonoPeruValido,
  normalizarTelefonoPeru,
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

export const PREFERENCIAS_POR_DEFECTO: PreferenciasNotificacion = {
  interno: true,
  email: false,
  whatsapp: false,
  whatsapp_consentimiento: false,
  recordatorio_cuotas: true,
  recordatorio_sesiones: true,
  recordatorio_reclamaciones: true,
  alerta_accesos: true,
};

/** Preferencias de aviso. WhatsApp exige teléfono y consentimiento expreso (Ley N.º 29733). */
export const esquemaPreferencias = z
  .object({
    telefono: z.string().trim().max(16, 'Hasta 16 caracteres.'),
    interno: z.boolean(),
    email: z.boolean(),
    whatsapp: z.boolean(),
    whatsapp_consentimiento: z.boolean(),
    recordatorio_cuotas: z.boolean(),
    recordatorio_sesiones: z.boolean(),
    recordatorio_reclamaciones: z.boolean(),
    alerta_accesos: z.boolean(),
  })
  .superRefine((d, ctx) => {
    if (d.telefono !== '' && !esTelefonoPeruValido(d.telefono, true)) {
      ctx.addIssue({ code: 'custom', path: ['telefono'], message: 'Ingresa un teléfono peruano válido de 9 dígitos que inicie con 9.' });
    } else if (d.whatsapp && d.telefono === '') {
      ctx.addIssue({ code: 'custom', path: ['telefono'], message: 'Registra tu número de teléfono para recibir avisos por WhatsApp.' });
    }
    if (d.whatsapp && !d.whatsapp_consentimiento) {
      ctx.addIssue({
        code: 'custom',
        path: ['whatsapp_consentimiento'],
        message: 'Debes autorizar expresamente el envío de recordatorios por WhatsApp (Ley N.º 29733).',
      });
    }
  });

export type DatosPreferencias = z.infer<typeof esquemaPreferencias>;

export function cuerpoPreferencias({ telefono, ...preferencias }: DatosPreferencias): PreferenciasNotificacion & { telefono: string | null } {
  const limpio = telefono.trim();
  return { telefono: limpio === '' ? null : normalizarTelefonoPeru(limpio), ...preferencias };
}

/** Confirmar con la contraseña actual (iniciar 2FA, cerrar sesiones). */
export const esquemaClaveActual = z.object({ current_password: z.string().min(1, MENSAJE_CLAVE_ACTUAL).max(1024) });

export const esquemaCodigoTotp = z.object({
  codigo: z.string().trim().refine(esCodigoTotpValido, 'El código debe tener exactamente 6 dígitos.'),
});

export const esquemaDesactivar2fa = z.object({
  current_password: z.string().min(1, MENSAJE_CLAVE_ACTUAL).max(1024),
  codigo: z.string().trim().refine(esCodigo2faValido, 'Ingresa un código de 6 dígitos o un código de recuperación válido.'),
});
