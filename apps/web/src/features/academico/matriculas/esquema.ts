import { z } from 'zod';
import { normalizarImporte } from '@/lib/panel/captura';
import { aCentimos, deCentimos, moneda } from '@/lib/panel/formato';
import { FECHA_MINIMA, LONGITUD } from '@/lib/panel/reglas';
import { esFechaCalendarioValida, esTextoSeguro } from '@/lib/panel/validacion';

/**
 * Validación del formulario de matrícula (registro y edición) en el navegador. Laravel vuelve a validar todo; esto
 * solo adelanta los errores con el mismo nombre de campo que devuelve la API, para pintarlos en su sitio.
 */

/** Lo que el formulario sabe al enviar, además de los valores escritos. */
export interface ContextoMatricula {
  /** Hoy en Lima (`AAAA-MM-DD`): ninguna fecha puede ser posterior. */
  hoy: string;
  /** Registro nuevo con su primer pago (ruta `con-pago`). */
  registraPago: boolean;
  /** Modalidad de cobro del registro: `parcial` o `pagada` (pago completo). */
  modalidad: string;
  /** Precio del curso en céntimos; `null` si no tiene precio o aún no se conoce. */
  precioCentimos: number | null;
  /** Edición que pasa la matrícula a anulada: pide motivo. */
  requiereMotivo: boolean;
}

export interface ValoresMatricula {
  estudianteId: number | null;
  cursoId: number | null;
  fechaMatricula: string;
  observaciones: string;
  fechaPago: string;
  referencia: string;
  monto: string;
  motivo: string;
}

const MENSAJE_IMPORTE = 'Ingresa un importe válido mayor a 0 (hasta 2 decimales).';

function fechaEnRango(valor: string, hoy: string): boolean {
  return esFechaCalendarioValida(valor) && valor >= FECHA_MINIMA && valor <= hoy;
}

function esquema(ctx: ContextoMatricula) {
  return z
    .object({
      estudianteId: z.number().nullable(),
      cursoId: z.number().nullable(),
      fechaMatricula: z.string(),
      observaciones: z.string(),
      fechaPago: z.string(),
      referencia: z.string(),
      monto: z.string(),
      motivo: z.string(),
    })
    .superRefine((v, c) => {
      const error = (campo: string, mensaje: string) => c.addIssue({ code: 'custom', path: [campo], message: mensaje });

      if (v.estudianteId === null) error('estudiante_id', 'Selecciona un estudiante.');
      if (v.cursoId === null) error('curso_id', 'Selecciona un curso.');
      if (!fechaEnRango(v.fechaMatricula, ctx.hoy)) error('fecha_matricula', 'La fecha de matrícula debe estar entre 2020 y hoy.');
      if (v.observaciones.trim() !== '' && !esTextoSeguro(v.observaciones, true)) error('observaciones', 'Las observaciones contienen caracteres no permitidos.');

      if (ctx.registraPago) {
        if (!fechaEnRango(v.fechaPago, ctx.hoy)) error('fecha_pago', 'La fecha de pago debe estar entre 2020 y hoy.');
        if (v.referencia.trim() !== '' && !esTextoSeguro(v.referencia)) error('referencia', 'La referencia contiene caracteres no permitidos.');
        const centimos = aCentimos(normalizarImporte(v.monto));
        const importeValido = Number.isFinite(centimos) && centimos > 0;
        if (ctx.modalidad === 'parcial') {
          if (!importeValido) error('monto', MENSAJE_IMPORTE);
          else if (ctx.precioCentimos !== null && centimos >= ctx.precioCentimos) {
            error('monto', `Para un pago parcial ingresa menos de ${moneda(deCentimos(ctx.precioCentimos))}.`);
          }
        } else if (ctx.modalidad === 'pagada' && ctx.precioCentimos === null && v.monto.trim() !== '' && !importeValido) {
          error('monto', MENSAJE_IMPORTE);
        }
      }

      if (ctx.requiereMotivo) {
        const motivo = v.motivo.trim();
        const { min, max } = LONGITUD.motivoMatricula;
        if (motivo.length < min || motivo.length > max) error('motivo', `Indica un motivo de entre ${min} y ${max} caracteres para anular la matrícula.`);
        else if (!esTextoSeguro(motivo)) error('motivo', 'El motivo contiene caracteres no permitidos.');
      }
    });
}

/** Errores por campo (forma de `ErrorPanel.errors`), o `null` si todo es válido. */
export function validarMatricula(valores: ValoresMatricula, ctx: ContextoMatricula): Record<string, string[]> | null {
  const resultado = esquema(ctx).safeParse(valores);
  if (resultado.success) return null;
  const errores: Record<string, string[]> = {};
  for (const problema of resultado.error.issues) {
    const campo = String(problema.path[0]);
    (errores[campo] ??= []).push(problema.message);
  }
  return errores;
}

/**
 * Importe que se envía con el registro: el escrito en un pago parcial; en un pago completo, el precio del curso o, si
 * el curso no lo tiene, el escrito. `null` si no hay importe que enviar.
 */
export function montoAEnviar(modalidad: string, monto: string, precioCentimos: number | null): string | null {
  const escrito = normalizarImporte(monto);
  if (modalidad === 'pagada' && precioCentimos !== null) return deCentimos(precioCentimos);
  return escrito === '' ? null : escrito;
}
