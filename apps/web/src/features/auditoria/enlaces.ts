import { rutas } from '@/lib/panel/rutas';

/**
 * Destino en el panel de la entidad de un registro de auditoría (`modelo` llega como clase de Laravel, p. ej.
 * `App\Models\Matricula`). Sin destino conocido devuelve null y el número se muestra sin enlace.
 */
export function enlaceEntidad(modelo: string | null, id: number | null): string | null {
  if (!modelo || id === null) return null;
  switch (modelo.split('\\').pop()) {
    case 'Estudiante':
      return rutas.estudiantes.ficha(id);
    case 'Curso':
      return rutas.cursos.ficha(id);
    case 'Matricula':
      return rutas.matriculas.detalle(id);
    case 'Convocatoria':
      return rutas.convocatorias.listado();
    case 'ObligacionPago':
    case 'TransaccionPago':
      return rutas.matriculas.listado();
    case 'Certificado':
      return rutas.certificados.listado();
    case 'User':
      return rutas.usuarios();
    case 'Role':
      return rutas.roles;
    case 'AprobacionInterna':
      return rutas.aprobaciones();
    default:
      return null;
  }
}
