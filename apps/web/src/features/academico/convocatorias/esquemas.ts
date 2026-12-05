import { z } from 'zod';
import { MESES, hoyLima, sumarDias } from '@/lib/panel/formato';
import { CUPOS_MAXIMOS_CONVOCATORIA, FECHA_MAXIMA, FECHA_MINIMA } from '@/lib/panel/reglas';
import { esFechaCalendarioValida, esTextoSeguro } from '@/lib/panel/validacion';

/**
 * Validación y cálculos de los formularios de convocatorias. Laravel vuelve a validarlo todo (y decide los cruces de
 * horario y las transiciones); esto adelanta el error con el nombre de campo que devuelve la API.
 */

export type ErroresCampo = Record<string, string[]>;

const FECHA_ISO = /^(\d{4})-(\d{2})-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

/** Convierte los problemas de zod en el mapa de errores por campo que usa `ErrorPanel`. */
function errores<T>(resultado: z.SafeParseReturnType<unknown, T>): ErroresCampo | null {
  if (resultado.success) return null;
  const mapa: ErroresCampo = {};
  for (const problema of resultado.error.issues) (mapa[problema.path.join('.')] ??= []).push(problema.message);
  return mapa;
}

const fechaEnRango = (v: string) => esFechaCalendarioValida(v) && v >= FECHA_MINIMA && v <= FECHA_MAXIMA;
const mensajeCupos = `Indica un número entero entre 1 y ${CUPOS_MAXIMOS_CONVOCATORIA}.`;
const cuposValidos = (v: string) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= CUPOS_MAXIMOS_CONVOCATORIA;

/** Nombre, fechas y cupos, comunes al alta, la edición y la «siguiente convocatoria». */
function periodo(cuposOpcionales: boolean) {
  return z
    .object({
      nombre: z.string().refine((v) => v.trim() === '' || esTextoSeguro(v), 'El nombre contiene caracteres no permitidos.'),
      fecha_inicio: z.string().refine(fechaEnRango, 'Indica una fecha de inicio válida entre 2020 y 2035.'),
      fecha_fin: z.string().refine(fechaEnRango, 'Indica una fecha de fin válida entre 2020 y 2035.'),
      cupos_maximos: z.string().trim().refine((v) => (cuposOpcionales && v === '') || cuposValidos(v), mensajeCupos),
    })
    .superRefine((v, c) => {
      if (fechaEnRango(v.fecha_inicio) && fechaEnRango(v.fecha_fin) && v.fecha_fin < v.fecha_inicio) {
        c.addIssue({ code: 'custom', path: ['fecha_fin'], message: 'La fecha de fin debe ser igual o posterior al inicio.' });
      }
    });
}

export interface DatosConvocatoria {
  nombre: string;
  modalidad: string;
  fecha_inicio: string;
  fecha_fin: string;
  cupos_maximos: string;
}

/** Alta o edición. En el alta, el curso es obligatorio (`cursoId` nulo = sin elegir). */
export function validarConvocatoria(datos: DatosConvocatoria, cursoId: number | null | undefined): ErroresCampo | null {
  const esquema = periodo(false).and(
    z.object({ curso_id: z.number().nullable().optional() }).refine((v) => v.curso_id !== null, { message: 'Selecciona un curso.', path: ['curso_id'] }),
  );
  return errores(esquema.safeParse({ ...datos, curso_id: cursoId }));
}

/** «Abrir siguiente convocatoria»: los cupos pueden quedar vacíos (se copian los de la actual). */
export function validarSiguiente(datos: Omit<DatosConvocatoria, 'modalidad'>): ErroresCampo | null {
  return errores(periodo(true).safeParse(datos));
}

export interface BloqueHorario {
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
}

const esquemaHorarios = z.array(z.object({ dia_semana: z.string(), hora_inicio: z.string(), hora_fin: z.string() })).superRefine((bloques, c) => {
  const error = (i: number, campo: keyof BloqueHorario, message: string) => c.addIssue({ code: 'custom', path: [i, campo], message });
  let hayFaltantes = false;
  bloques.forEach((b, i) => {
    if (!HORA.test(b.hora_inicio)) {
      error(i, 'hora_inicio', 'Indica la hora de inicio.');
      hayFaltantes = true;
    }
    if (!HORA.test(b.hora_fin)) {
      error(i, 'hora_fin', 'Indica la hora de fin.');
      hayFaltantes = true;
    } else if (HORA.test(b.hora_inicio) && b.hora_fin <= b.hora_inicio) {
      error(i, 'hora_fin', 'La hora de fin debe ser posterior a la hora de inicio.');
      hayFaltantes = true;
    }
  });
  if (hayFaltantes) return;
  // Dos bloques del mismo día no pueden solaparse: se marca el segundo.
  for (let i = 0; i < bloques.length; i++) {
    for (let j = i + 1; j < bloques.length; j++) {
      const [a, b] = [bloques[i], bloques[j]];
      if (a.dia_semana === b.dia_semana && a.hora_inicio < b.hora_fin && b.hora_inicio < a.hora_fin) {
        error(j, 'hora_inicio', 'Este bloque se cruza con otro horario del mismo día.');
      }
    }
  }
});

/** Errores con el nombre de campo de Laravel: `horarios.0.hora_fin`. */
export function validarHorarios(bloques: readonly BloqueHorario[]): ErroresCampo | null {
  const resultado = errores(esquemaHorarios.safeParse(bloques));
  return resultado ? Object.fromEntries(Object.entries(resultado).map(([campo, m]) => [`horarios.${campo}`, m])) : null;
}

/** Días entre dos fechas AAAA-MM-DD (fin − inicio). */
export function diasEntre(inicio: string, fin: string): number {
  const aUtc = (iso: string) => {
    const [anio, mes, dia] = iso.split('-').map(Number);
    return Date.UTC(anio, mes - 1, dia);
  };
  return Math.round((aUtc(fin) - aUtc(inicio)) / 86_400_000);
}

/**
 * Fechas propuestas para la siguiente convocatoria: empieza una semana después de que termine la actual (o mañana, si
 * eso ya pasó) y dura lo mismo.
 */
export function fechasSiguiente(inicio: string, fin: string, hoy: string = hoyLima()): { inicio: string; fin: string } {
  const duracion = Math.max(0, diasEntre(inicio, fin));
  const manana = sumarDias(hoy, 1);
  const propuesto = sumarDias(fin, 7);
  const nuevoInicio = propuesto > manana ? propuesto : manana;
  return { inicio: nuevoInicio, fin: sumarDias(nuevoInicio, duracion) };
}

/** Nombre sugerido «Curso · mes año» a partir de la fecha de inicio (AAAA-MM-DD). */
export function nombreSugerido(curso: { nombre: string } | null, inicio: string): string {
  if (!curso) return '';
  const coincide = FECHA_ISO.exec(inicio);
  const mes = coincide ? MESES[Number(coincide[2]) - 1] : undefined;
  return coincide && mes ? `${curso.nombre} · ${mes} ${coincide[1]}`.slice(0, 160) : curso.nombre;
}

/** ¿La fecha está completa (AAAA-MM-DD)? Sirve para ofrecer el nombre sugerido. */
export const fechaCompleta = (valor: string) => FECHA_ISO.test(valor);
