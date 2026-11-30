/**
 * Convierte el listado detallado de cursos («Título: resumen Modalidad: … Duración: …», una línea por curso) en una
 * comparación: lo que todos comparten y lo que cambia en cada uno. Solo reordena datos que ya vienen en la respuesta
 * verificada; ante cualquier duda devuelve `null` y el chat muestra el texto tal como llegó. Sin imports, para probarlo
 * con `node --test`.
 */

const ETIQUETAS = ['Modalidad', 'Duración', 'Inicio', 'Horario', 'Requisitos', 'Certificación', 'Precio público', 'Consultas'] as const;
const PATRON_ETIQUETA = new RegExp(`(?:^|\\s)(${ETIQUETAS.join('|')}):\\s`, 'g');

export interface DatoCurso {
  etiqueta: string;
  /** `null`: ese curso no tiene el dato publicado. */
  valor: string | null;
}

export interface Comparacion {
  comunes: { etiqueta: string; valor: string }[];
  cursos: { titulo: string; diferencias: DatoCurso[] }[];
}

/** El punto final lo pone la frase, no el dato; el de «p. m.» sí es parte del dato. */
function limpiarValor(valor: string): string {
  const sinPunto = valor.trim().replace(/[.\s]+$/, '');
  return /\b[ap]\.\s?m$/i.test(sinPunto) ? `${sinPunto}.` : sinPunto;
}

/** Para comparar: sin mayúsculas, tildes, espacios repetidos ni punto final. Una errata sí cuenta como diferencia. */
function normalizar(valor: string): string {
  return valor.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
}

function datosDeFicha(texto: string): Map<string, string> | null {
  const marcas = [...texto.matchAll(PATRON_ETIQUETA)];
  const datos = new Map<string, string>();
  for (const [i, marca] of marcas.entries()) {
    const valor = limpiarValor(texto.slice(marca.index + marca[0].length, marcas[i + 1]?.index ?? texto.length));
    if (valor === '' || datos.has(marca[1])) return null;
    datos.set(marca[1], valor);
  }
  return datos.size > 0 ? datos : null;
}

export function compararCursos(texto: string, tarjetas: readonly { tipo: string; titulo: string }[] | undefined): Comparacion | null {
  if (!tarjetas || tarjetas.length < 2 || tarjetas.some((t) => t.tipo !== 'curso')) return null;
  const lineas = texto.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  // Cada línea debe ser la ficha de una tarjeta y viceversa: así no se descarta ningún texto.
  if (lineas.length !== tarjetas.length) return null;

  const fichas: { titulo: string; datos: Map<string, string> }[] = [];
  for (const { titulo } of tarjetas) {
    const propias = lineas.filter((l) => l.startsWith(`${titulo}: `));
    if (propias.length !== 1) return null;
    const datos = datosDeFicha(propias[0].slice(titulo.length + 2));
    if (datos === null) return null;
    fichas.push({ titulo, datos });
  }

  const presentes = ETIQUETAS.filter((e) => fichas.some((f) => f.datos.has(e)));
  const esComun = (etiqueta: string) => {
    const valores = fichas.map((f) => f.datos.get(etiqueta));
    return valores.every((v) => v !== undefined && normalizar(v) === normalizar(valores[0] ?? ''));
  };

  return {
    comunes: presentes.filter(esComun).map((etiqueta) => ({ etiqueta, valor: fichas[0].datos.get(etiqueta) as string })),
    cursos: fichas.map(({ titulo, datos }) => ({
      titulo,
      diferencias: presentes.filter((e) => !esComun(e)).map((etiqueta) => ({ etiqueta, valor: datos.get(etiqueta) ?? null })),
    })),
  };
}

/*
 * Otras respuestas con formato fijo. La regla es la misma que arriba: solo se reordena lo que llegó; ante cualquier duda
 * se devuelve `null` y se muestra el texto original. Las frases son las de Horus AI (`catalog.py`, `chat_engine.py`): si
 * cambian allí, aquí simplemente deja de aplicarse el formato.
 */

export interface DatoPublicado {
  etiqueta: string;
  valor: string;
}

export interface Ficha {
  titulo: string;
  resumen: string;
  datos: DatoPublicado[];
  /** Horus AI lo añade al final de la ficha («… Temario: …»); son frases libres y se muestran aparte, completas. */
  temario: string | null;
}

/** Una frase nueva dentro de un valor: probablemente es texto añadido que quedaría escondido en ese dato. */
const FRASE_AÑADIDA = /[.!?]\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/;

/** Una sola ficha «Título: resumen Modalidad: … Duración: …». Con tarjeta, el título debe ser el suyo. */
export function leerFicha(texto: string, tarjetas: readonly { tipo: string; titulo: string }[] | undefined): Ficha | null {
  const linea = texto.trim();
  if (linea.includes('\n')) return null;
  let titulo: string;
  if (tarjetas && tarjetas.length > 0) {
    if (tarjetas.length !== 1 || tarjetas[0].tipo !== 'curso' || !linea.startsWith(`${tarjetas[0].titulo}: `)) return null;
    titulo = tarjetas[0].titulo;
  } else {
    const sinTarjeta = /^([^:.«»?!]{2,120}): /.exec(linea);
    if (sinTarjeta === null) return null;
    titulo = sinTarjeta[1];
  }
  const completo = linea.slice(titulo.length + 2);
  const marcaTemario = /\sTemario:\s+(?=\S)/.exec(completo);
  const cuerpo = marcaTemario === null ? completo : completo.slice(0, marcaTemario.index);
  const temario = marcaTemario === null ? null : completo.slice(marcaTemario.index + marcaTemario[0].length);
  const primera = [...cuerpo.matchAll(PATRON_ETIQUETA)][0];
  if (primera === undefined) return null;
  const datos = datosDeFicha(cuerpo.slice(primera.index));
  if (datos === null || datos.size < 2 || [...datos.values()].some((valor) => FRASE_AÑADIDA.test(valor))) return null;
  return {
    titulo,
    resumen: cuerpo.slice(0, primera.index).trim(),
    datos: [...datos].map(([etiqueta, valor]) => ({ etiqueta, valor })),
    temario,
  };
}

const LISTA_DE_CURSOS = /^Cursos y capacitaciones vigentes: ([^\n]+?)\. (Pregúntame por cualquiera para ver su modalidad o requisitos\.)$/;

export function leerListaDeCursos(texto: string): { titulos: string[]; pie: string } | null {
  const partes = LISTA_DE_CURSOS.exec(texto.trim());
  if (partes === null) return null;
  const titulos = partes[1].split('; ').map((t) => t.trim());
  if (titulos.some((t) => t === '') || new Set(titulos).size !== titulos.length) return null;
  return { titulos, pie: partes[2] };
}

export interface FilaHorario {
  titulo: string;
  datos: DatoPublicado[];
  /** Frase del servidor cuando un dato no está publicado. */
  nota: string | null;
}

export interface Horarios {
  antes: string[];
  filas: FilaHorario[];
  despues: string[];
}

const LINEA_HORARIO =
  /^«([^»]+)»: (?:inicia el ([^;]+); el horario es (.+)|inicia el ([^;]+)|el horario es (.+); (la fecha de inicio la confirma un asesor)|(las fechas y horarios los confirma un asesor))\.$/;

const conMayuscula = (frase: string) => `${frase.charAt(0).toUpperCase()}${frase.slice(1)}.`;

function filaDeHorario(linea: string): FilaHorario | null {
  const m = LINEA_HORARIO.exec(linea);
  if (m === null) return null;
  const [, titulo, inicio, horario, soloInicio, soloHorario, sinInicio, sinNada] = m;
  const datos: DatoPublicado[] = [];
  const fecha = inicio ?? soloInicio;
  const horas = horario ?? soloHorario;
  if (fecha !== undefined) datos.push({ etiqueta: 'Inicio', valor: limpiarValor(fecha) });
  if (horas !== undefined) datos.push({ etiqueta: 'Horario', valor: limpiarValor(horas) });
  const aviso = sinInicio ?? sinNada;
  return { titulo, datos, nota: aviso === undefined ? null : conMayuscula(aviso) };
}

/** Dos o más líneas seguidas de horarios; la introducción y el cierre se conservan como texto. */
export function leerHorarios(texto: string): Horarios | null {
  const lineas = texto.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const filas = lineas.map(filaDeHorario);
  const primera = filas.findIndex((f) => f !== null);
  if (primera === -1) return null;
  let fin = primera;
  while (fin < filas.length && filas[fin] !== null) fin += 1;
  const antes = lineas.slice(0, primera);
  const despues = lineas.slice(fin);
  // Otra línea de un curso (modalidad, duración…) o filas separadas: no es un listado de horarios.
  if (fin - primera < 2 || filas.slice(fin).some((f) => f !== null) || [...antes, ...despues].some((l) => l.startsWith('«'))) return null;
  return { antes, filas: filas.slice(primera, fin) as FilaHorario[], despues };
}

/** La advertencia entre paréntesis de un paso de matrícula pasa a ser una nota bajo ese paso. */
export function separarAdvertencia(paso: string): { texto: string; nota: string | null } {
  const m = /\s*\((no compartas [^()]*)\)/i.exec(paso);
  if (m === null) return { texto: paso, nota: null };
  return { texto: paso.slice(0, m.index) + paso.slice(m.index + m[0].length), nota: conMayuscula(m[1]) };
}

export const MOTIVO_ALTERNATIVA = 'Alternativa vigente disponible en Horus Group.';

/** Todas las tarjetas repiten la misma frase genérica: se dice una sola vez como encabezado. */
export function sonAlternativas(tarjetas: readonly { motivo?: string }[] | undefined): boolean {
  return tarjetas !== undefined && tarjetas.length > 0 && tarjetas.every((t) => t.motivo === MOTIVO_ALTERNATIVA);
}
