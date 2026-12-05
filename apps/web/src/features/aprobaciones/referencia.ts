import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { rutas } from '@/lib/panel/rutas';

/**
 * Destino de la referencia libre de una solicitud («MAT-12», «EST-3», un DNI, «REC-…», «CNV-…»). Si no se reconoce,
 * devuelve null y la referencia se muestra sin enlace.
 */
export function rutaDeReferencia(referencia: string): string | null {
  const limpia = referencia.trim();
  const matricula = /^MAT-?#?(\d+)$/i.exec(limpia);
  if (matricula) return rutas.matriculas.detalle(matricula[1]);
  const estudiante = /^EST-?#?(\d+)$/i.exec(limpia);
  if (estudiante) return rutas.estudiantes.ficha(estudiante[1]);
  if (/^\d{8}$/.test(limpia)) return rutas.estudiantes.listado({ busqueda: limpia });
  if (RECLAMACIONES_EN_PANEL && /^REC-[\w-]+$/i.test(limpia)) return rutas.reclamaciones.listado({ busqueda: limpia });
  if (/^(?:CNV|ED)-[\w-]+$/i.test(limpia)) return rutas.convocatorias.listado({ busqueda: limpia });
  return null;
}
