/**
 * Sanitizadores de entrada en vivo y validadores puros compartidos por todos los formularios del panel y acceso.
 *
 * Módulo puro (sin React ni imports del navegador) para poder probarlo directamente con `node --test` y mantener
 * paridad exacta con las reglas de `apps/api/app/Rules/*`.
 */

export type FiltroEntrada =
  | 'digitos'
  | 'letras'
  | 'rol'
  | 'decimal'
  | 'decimal_signo'
  | 'codigo'
  | 'codigo_2fa'
  | 'telefono_peru';

/** Normaliza un importe decimal al escribir o pegar: convierte coma en punto, conserva solo dígitos y hasta 2 decimales. */
function filtrarDecimal(valor: string, permitirSigno: boolean): string {
  const signo = permitirSigno && valor.trimStart().startsWith('-') ? '-' : '';
  const limpio = valor.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const punto = limpio.indexOf('.');
  if (punto === -1) return `${signo}${limpio}`;
  const enteros = limpio.slice(0, punto);
  const decimales = limpio
    .slice(punto + 1)
    .replace(/\./g, '')
    .slice(0, 2);
  return `${signo}${enteros}.${decimales}`;
}

/** Filtra caracteres no permitidos en el campo antes de propagar `onChange`. */
export function aplicarFiltroEntrada(valor: string, filtro: FiltroEntrada): string {
  switch (filtro) {
    case 'digitos':
      return valor.replace(/\D+/g, '');
    case 'letras':
      return valor.replace(/[^\p{L}\s'\-.]/gu, '');
    case 'rol':
      return valor.replace(/[^\p{L}\s_-]/gu, '');
    case 'decimal':
      return filtrarDecimal(valor, false);
    case 'decimal_signo':
      return filtrarDecimal(valor, true);
    case 'codigo':
      return valor.replace(/[^A-Za-z0-9_-]/g, '');
    case 'codigo_2fa':
      return valor.replace(/[^A-Za-z0-9-]/g, '');
    case 'telefono_peru': {
      const tieneMas = valor.trimStart().startsWith('+');
      const cuerpo = valor.replace(/[^0-9\s()-]/g, '');
      return tieneMas ? `+${cuerpo}` : cuerpo;
    }
  }
}

/** Nombre propio de persona: solo letras Unicode, espacios, apóstrofe, guion y punto, con al menos una letra. */
export function esSoloLetras(valor: string): boolean {
  const limpio = valor.trim();
  return limpio.length > 0 && /^[\p{L}\s'\-.]+$/u.test(limpio) && /\p{L}/u.test(limpio);
}

/** Nombre de rol: solo letras Unicode, espacios, guion y guion bajo, con al menos una letra. */
export function esNombreRol(valor: string): boolean {
  const limpio = valor.trim();
  return limpio.length > 0 && /^[\p{L}\s_-]+$/u.test(limpio) && /\p{L}/u.test(limpio);
}

/** Correo con dominio válido (al menos un punto y TLD de 2+ caracteres). */
export const FORMA_CORREO_ESTRICTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function esCorreoValido(valor: string): boolean {
  return FORMA_CORREO_ESTRICTA.test(valor.trim());
}

/** Teléfono móvil peruano de 9 dígitos iniciando en 9 (acepta opcionalmente +51/51, espacios y guiones). */
export function normalizarTelefonoPeru(valor: string): string {
  const limpio = valor.trim().replace(/[\s\-()]+/g, '');
  if (limpio.startsWith('+51') && limpio.length === 12) return limpio.slice(3);
  if (limpio.startsWith('51') && limpio.length === 11) return limpio.slice(2);
  return limpio;
}

export function esTelefonoPeruValido(valor: string, permitirPrefijo = true): boolean {
  const comparar = permitirPrefijo ? normalizarTelefonoPeru(valor) : valor.trim();
  return /^9\d{8}$/.test(comparar);
}

/** Política de contraseñas alineada con `App\Support\PasswordPolicy`: 10..72 caracteres, mayúscula, minúscula y número. */
export function validarClavePolitica(clave: string): string | null {
  if (clave.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (clave.length > 72) return 'La contraseña no puede superar los 72 caracteres.';
  if (!/[a-z]/.test(clave) || !/[A-Z]/.test(clave) || !/\d/.test(clave)) {
    return 'La contraseña debe incluir mayúsculas, minúsculas y al menos un número.';
  }
  return null;
}

/** Verifica formato `AAAA-MM-DD` y existencia real en el calendario (rechaza p. ej. `2000-02-31`). */
export function esFechaCalendarioValida(iso: string): boolean {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!coincidencia) return false;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/** Rechaza `<`, `>` y caracteres de control (en multilínea permite `\n`, `\r` y `\t`). */
export function esTextoSeguro(valor: string, multilinea = false): boolean {
  if (/[<>]/.test(valor)) return false;
  const patronControl = multilinea ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/;
  return !patronControl.test(valor);
}

/** Valida un archivo Excel `.xlsx` de hasta 1 MB antes de subirlo. */
export function validarArchivoXlsx(archivo: { name: string; size: number } | null): string | null {
  if (!archivo) return 'Adjunta la planilla Excel (.xlsx).';
  if (!archivo.name.toLowerCase().endsWith('.xlsx')) return 'La planilla debe tener extensión .xlsx.';
  if (archivo.size > 1024 * 1024) return 'La planilla supera el límite de 1 MB.';
  return null;
}

/** Código 2FA (TOTP 6 dígitos o código de recuperación alfanumérico con guiones). */
export function esCodigo2faValido(valor: string): boolean {
  return /^[A-Za-z0-9-]{6,32}$/.test(valor.trim());
}

/** Código TOTP estricto de 6 dígitos (usado al confirmar la activación 2FA). */
export function esCodigoTotpValido(valor: string): boolean {
  return /^\d{6}$/.test(valor.trim());
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identificador UUID (expedientes de reclamación): evita consultar la API con rutas imposibles. */
export function esUuid(valor: string): boolean {
  return UUID.test(valor);
}
