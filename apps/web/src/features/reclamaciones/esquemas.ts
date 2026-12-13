import { z } from 'zod';
import { esTextoSeguro } from '@/lib/panel/validacion';

/**
 * Esquemas de la gestión de un expediente (`POST compartido/reclamaciones/{id}/gestion`), con los límites de
 * `GestionarReclamacionRequest`. Laravel vuelve a validar todo; esto solo adelanta el error.
 */
export const LIMITES_GESTION = { nota: 2000, respuesta: 10000, constanciaCarta: 255 } as const;
const L = LIMITES_GESTION;

const MENSAJE_CONFIRMAR = 'Confirma que deseas enviar un correo real al consumidor.';

const texto = (max: number, vacio: string, invalido: string, multilinea = false) =>
  z
    .string()
    .trim()
    .min(1, vacio)
    .max(max, `Admite hasta ${max} caracteres.`)
    .refine((v) => esTextoSeguro(v, multilinea), invalido);

const opcional = (max: number, invalido: string, multilinea = false) =>
  z
    .string()
    .trim()
    .max(max, `Admite hasta ${max} caracteres.`)
    .refine((v) => v === '' || esTextoSeguro(v, multilinea), invalido);

export const esquemaResponsable = z.object({ responsable_id: z.string() });
export const esquemaTipo = z.object({ tipo: z.enum(['reclamo', 'queja']) });
export const esquemaNota = z.object({ nota: texto(L.nota, 'Escribe una nota antes de guardar.', 'La nota contiene caracteres no permitidos.', true) });

/** Respuesta formal: por carta exige la constancia; por correo (y con el correo activo), confirmar el envío. */
export const crearEsquemaRespuesta = (correoActivo: boolean) =>
  z
    .object({
      canal: z.enum(['correo', 'carta']),
      respuesta: texto(L.respuesta, 'Escribe la respuesta formal.', 'La respuesta contiene caracteres no permitidos.', true),
      constancia: opcional(L.constanciaCarta, 'La constancia contiene caracteres no permitidos.'),
      confirmar_envio: z.boolean(),
    })
    .superRefine((d, ctx) => {
      if (d.canal === 'carta' && d.constancia.trim() === '') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['constancia'], message: 'Para una respuesta por carta indica fecha, medio y cargo o guía.' });
      }
      if (d.canal === 'correo' && correoActivo && !d.confirmar_envio) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmar_envio'], message: MENSAJE_CONFIRMAR });
      }
    });

/** ¿La respuesta saldrá como correo real? (decide si se pide y se envía `confirmar_envio`). */
export const respuestaEnviaCorreo = (correoActivo: boolean, canal: string) => correoActivo && canal === 'correo';
