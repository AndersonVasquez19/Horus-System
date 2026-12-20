/**
 * Verificación pública de certificados: tipos y clasificación de la respuesta de Laravel. Sin dependencias del servidor
 * para poder probarlo con Vitest; la llamada HTTP vive en `horus-api.ts` (`verificarCertificado`).
 */

/** Mismo formato que acepta la API (`/certificados/{codigo}`): letras, dígitos y guiones, de 4 a 32 caracteres. */
export const PATRON_CODIGO_CERTIFICADO = /^[A-Za-z0-9-]{4,32}$/;

export interface DatosCertificado {
  codigo: string;
  curso: string;
  /** Fecha de emisión `AAAA-MM-DD` (día en Lima). */
  fecha_emision: string;
  /** Iniciales del titular («A. P. C.»): la API nunca envía el nombre completo ni el DNI. */
  titular_abreviado: string;
  duracion_horas?: number | null;
  edicion?: string | null;
}

export type ResultadoVerificacion =
  | { estado: 'valido'; datos: DatosCertificado }
  | { estado: 'anulado'; datos: DatosCertificado }
  | { estado: 'no_encontrado' }
  | { estado: 'no_disponible' };

/** Mayúsculas y sin espacios: lo que alguien teclea o pega desde un PDF impreso. */
export function normalizarCodigo(texto: string): string {
  return texto.replace(/\s+/g, '').toUpperCase();
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor !== '';
}

function leerDatos(cuerpo: unknown): { valido: boolean; datos: DatosCertificado } | null {
  const data = (cuerpo as { data?: Record<string, unknown> } | null)?.data;
  if (data === null || typeof data !== 'object') return null;
  if (!esTexto(data.codigo) || !esTexto(data.curso) || !esTexto(data.fecha_emision) || !esTexto(data.titular_abreviado)) return null;
  return {
    valido: data.valido === true,
    datos: {
      codigo: data.codigo,
      curso: data.curso,
      fecha_emision: data.fecha_emision,
      titular_abreviado: data.titular_abreviado,
      duracion_horas: typeof data.duracion_horas === 'number' ? data.duracion_horas : null,
      edicion: esTexto(data.edicion) ? data.edicion : null,
    },
  };
}

/** 404 → no existe; 200 con datos → válido o anulado; cualquier otra cosa → el servicio no respondió bien. */
export function clasificarVerificacion(estadoHttp: number, cuerpo: unknown): ResultadoVerificacion {
  if (estadoHttp === 404) return { estado: 'no_encontrado' };
  if (estadoHttp !== 200) return { estado: 'no_disponible' };
  const leido = leerDatos(cuerpo);
  if (leido === null) return { estado: 'no_disponible' };
  return { estado: leido.valido ? 'valido' : 'anulado', datos: leido.datos };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** `2026-12-20` → «20 de diciembre de 2026». Si el formato no es el esperado, devuelve el texto tal cual. */
export function fechaLarga(iso: string): string {
  const [anio, mes, dia] = iso.split('-');
  const nombre = MESES[Number(mes) - 1];
  return anio && dia && nombre ? `${Number(dia)} de ${nombre} de ${anio}` : iso;
}
