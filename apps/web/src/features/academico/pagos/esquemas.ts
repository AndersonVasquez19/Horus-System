import { z } from 'zod';
import { IMPORTE } from '@/lib/panel/captura';
import { hoyLima } from '@/lib/panel/formato';
import { FECHA_MAXIMA, FECHA_MINIMA, LONGITUD } from '@/lib/panel/reglas';
import { esFechaCalendarioValida, esTextoSeguro } from '@/lib/panel/validacion';

/**
 * Validación de los formularios de pagos en el navegador. Laravel vuelve a validar todo: esto solo adelanta el error
 * para no hacer viajes inútiles.
 */

const importePositivo = z
  .string()
  .regex(IMPORTE, 'Importe válido, hasta 2 decimales (por ejemplo 25,50).')
  .refine((v) => Number(v) > 0, 'Debe ser mayor que cero.');

export const esquemaObligacion = z.object({
  concepto: z
    .string()
    .trim()
    .min(3, 'Indica el concepto (mínimo 3 caracteres).')
    .max(120, 'Hasta 120 caracteres.')
    .refine((v) => esTextoSeguro(v), 'No puede contener los caracteres < ni >.'),
  plan: z.enum(['completo', 'fraccionado']),
  monto_total: importePositivo,
});

export const esquemaPago = z.object({
  metodo: z.string().min(1, 'Elige el método de pago.'),
  monto: importePositivo,
  fecha_pago: z
    .string()
    .trim()
    .refine((v) => esFechaCalendarioValida(v) && v >= FECHA_MINIMA && v <= hoyLima(), 'La fecha del pago debe estar entre 2020 y hoy.'),
  referencia: z
    .string()
    .trim()
    .max(LONGITUD.referenciaPago.max, `Hasta ${LONGITUD.referenciaPago.max} caracteres.`)
    .refine((v) => esTextoSeguro(v), 'Contiene caracteres no permitidos.'),
});

export const esquemaMotivo = z.object({
  motivo: z
    .string()
    .trim()
    .min(LONGITUD.motivoPago.min, `Escribe al menos ${LONGITUD.motivoPago.min} caracteres.`)
    .max(LONGITUD.motivoPago.max, `Hasta ${LONGITUD.motivoPago.max} caracteres.`)
    .refine((v) => esTextoSeguro(v), 'No puede contener los caracteres < ni >.'),
});

/** Una cuota del plan fraccionado, tal como la escribe la persona (importe sin normalizar). */
export interface CuotaBorrador {
  monto: string;
  vence: string;
}

/** Revisa las cuotas de un plan fraccionado: importes y fechas válidos, en orden y que sumen el total. */
export function problemaCuotas(cuotas: readonly CuotaBorrador[], totalCentimos: number, aCentimos: (v: string) => number): string | null {
  const invalida = cuotas.some((c) => {
    const centimos = aCentimos(c.monto);
    return !Number.isFinite(centimos) || centimos <= 0 || !esFechaCalendarioValida(c.vence) || c.vence < FECHA_MINIMA || c.vence > FECHA_MAXIMA;
  });
  if (invalida) return 'Completa un importe mayor que cero y una fecha válida (2020–2035) para cada cuota.';
  for (let i = 1; i < cuotas.length; i++) {
    if (cuotas[i].vence < cuotas[i - 1].vence) return 'Las fechas de vencimiento de las cuotas deben ir en orden cronológico.';
  }
  const suma = cuotas.reduce((t, c) => t + aCentimos(c.monto), 0);
  if (suma !== totalCentimos) return 'La suma de las cuotas debe igualar el monto total.';
  return null;
}

/** Operaciones que piden un motivo escrito. */
export type TipoMotivo = 'rechazar' | 'reversar' | 'solicitar_reverso' | 'anular';

export interface Motivo {
  tipo: TipoMotivo;
  /** Ruta de la API que recibe el motivo. */
  destino: string;
  titulo: string;
  boton: string;
}

/** Motivos frecuentes por operación: se ofrecen como atajos, la persona puede escribir otro. */
export const MOTIVOS_FRECUENTES: Record<TipoMotivo, readonly string[]> = {
  rechazar: ['Comprobante ilegible o incompleto', 'Monto no coincide con la captura', 'Operación duplicada o inexistente'],
  reversar: ['Pago duplicado por error operativo', 'Monto confirmado incorrecto', 'Devolución aprobada al estudiante'],
  solicitar_reverso: ['Pago duplicado por error operativo', 'Monto confirmado incorrecto', 'Devolución solicitada por el estudiante'],
  anular: ['Matrícula anulada por el estudiante', 'Obligación creada por error', 'Cambio de plan o curso antes de pagos'],
};

/** Texto que acompaña al diálogo de cada motivo. */
export const DESCRIPCION_MOTIVO: Partial<Record<TipoMotivo, string>> = {
  reversar: 'El pago original no se modifica: se registra una transacción compensatoria.',
  solicitar_reverso: 'Se enviará una solicitud a Gerencia en Aprobaciones; el pago no se reversa todavía.',
};
