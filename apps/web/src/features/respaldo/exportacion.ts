/** Lógica pura de «Exportar datos»: paquetes por área, consulta de descarga y validación. */
import type { GrupoRespaldo, SeccionRespaldo } from './tipos';

export type Paquete = 'todo' | 'academico' | 'finanzas' | 'atencion';

export const PAQUETES: readonly { paquete: Paquete; etiqueta: string; detalle: string }[] = [
  { paquete: 'todo', etiqueta: 'Todo', detalle: 'Todas las áreas.' },
  { paquete: 'academico', etiqueta: 'Académico', detalle: 'Estudiantes, cursos, convocatorias y matrículas.' },
  { paquete: 'finanzas', etiqueta: 'Finanzas', detalle: 'Cobros, pagos y caja.' },
  { paquete: 'atencion', etiqueta: 'Atención y control', detalle: 'Reclamaciones, avisos y auditoría.' },
];

export const grupoDe = (s: SeccionRespaldo): GrupoRespaldo => s.grupo ?? 'administracion';

/** Claves de las secciones que incluye un paquete. */
export const clavesDePaquete = (secciones: readonly SeccionRespaldo[], paquete: Paquete): string[] =>
  secciones.filter((s) => paquete === 'todo' || grupoDe(s) === paquete).map((s) => s.clave);

/** Consulta de `compartido/respaldo/exportar`. Sin `tablas` Laravel incluye todas: la lista se envía solo si no van todas. */
export function consultaExportacion(opciones: { seleccionadas: readonly string[]; total: number; desde: string; hasta: string }): string {
  const qs = new URLSearchParams();
  if (opciones.seleccionadas.length < opciones.total) qs.set('tablas', opciones.seleccionadas.join(','));
  if (opciones.desde !== '') qs.set('desde', opciones.desde);
  if (opciones.hasta !== '') qs.set('hasta', opciones.hasta);
  const texto = qs.toString();
  return texto === '' ? '' : `?${texto}`;
}

/** Error del formulario antes de descargar, o `null`. */
export function errorExportacion(seleccionadas: readonly string[], desde: string, hasta: string): string | null {
  if (seleccionadas.length === 0) return 'Este paquete no tiene datos para descargar.';
  if (desde !== '' && hasta !== '' && desde > hasta) return 'La fecha «Desde» no puede ser posterior a «Hasta».';
  return null;
}
