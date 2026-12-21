/**
 * Rutas del panel: única fuente de las direcciones `/admin/academico/...`. Ningún componente escribe una ruta a mano.
 * Sirve en el servidor y en el navegador.
 */
import { rutaFicha, rutaSinFicha } from './ficha-modal';

export const BASE_PANEL = '/admin/academico';

type Id = number | string;
type Consulta = Record<string, string | number | boolean | null | undefined>;

/** Une una ruta con su consulta; omite los valores vacíos o falsos. */
export function conConsulta(ruta: string, consulta: Consulta = {}): string {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(consulta)) {
    if (valor === null || valor === undefined || valor === '' || valor === false) continue;
    parametros.set(clave, valor === true ? '1' : String(valor));
  }
  const texto = parametros.toString();
  return texto === '' ? ruta : `${ruta}?${texto}`;
}

const seccion = (nombre: string) => `${BASE_PANEL}/${nombre}`;

export const rutas = {
  inicio: BASE_PANEL,
  perfil: seccion('perfil'),
  notificaciones: seccion('notificaciones'),

  estudiantes: {
    listado: (consulta?: Consulta) => conConsulta(seccion('estudiantes'), consulta),
    /** Ficha en modal sobre el listado (`?ver=`), conservando los filtros de `busqueda`. */
    ficha: (id: Id, busqueda = '') => rutaFicha(seccion('estudiantes'), id, busqueda),
    sinFicha: (busqueda: string) => rutaSinFicha(seccion('estudiantes'), busqueda),
    detalle: (id: Id) => `${seccion('estudiantes')}/${id}`,
  },
  cursos: {
    listado: (consulta?: Consulta) => conConsulta(seccion('cursos'), consulta),
    ficha: (id: Id, busqueda = '', opciones: { pestana?: 'publicacion'; preparar?: boolean } = {}) =>
      rutaFicha(seccion('cursos'), id, busqueda, opciones),
    sinFicha: (busqueda: string) => rutaSinFicha(seccion('cursos'), busqueda),
    detalle: (id: Id) => `${seccion('cursos')}/${id}`,
    publicacion: (id: Id, opciones: { preparar?: boolean } = {}) =>
      conConsulta(`${seccion('cursos')}/${id}/publicacion`, { preparar: opciones.preparar }),
  },
  convocatorias: {
    listado: (consulta?: Consulta) => conConsulta(seccion('convocatorias'), consulta),
    detalle: (id: Id, consulta?: Consulta) => conConsulta(`${seccion('convocatorias')}/${id}`, consulta),
  },
  matriculas: {
    listado: (consulta?: Consulta) => conConsulta(seccion('matriculas'), consulta),
    detalle: (id: Id, consulta?: Consulta) => conConsulta(`${seccion('matriculas')}/${id}`, consulta),
    editar: (id: Id) => conConsulta(`${seccion('matriculas')}/${id}`, { editar: true }),
    nueva: (consulta?: { estudiante_id?: Id; curso_id?: Id; convocatoria?: string }) => conConsulta(`${seccion('matriculas')}/nueva`, consulta),
  },
  certificados: {
    listado: (consulta?: Consulta) => conConsulta(seccion('certificados'), consulta),
  },
  reportes: (consulta?: Consulta) => conConsulta(seccion('reportes'), consulta),
  asistente: (consulta?: Consulta) => conConsulta(seccion('asistente'), consulta),
  reclamaciones: {
    listado: (consulta?: Consulta) => conConsulta(seccion('reclamaciones'), consulta),
    detalle: (id: Id) => `${seccion('reclamaciones')}/${id}`,
    hoja: (id: Id) => `${seccion('reclamaciones')}/${id}/hoja`,
  },
  mensajes: (consulta?: Consulta) => conConsulta(seccion('mensajes'), consulta),
  aprobaciones: (consulta?: Consulta) => conConsulta(seccion('aprobaciones'), consulta),
  usuarios: (consulta?: Consulta) => conConsulta(seccion('usuarios'), consulta),
  roles: seccion('roles'),
  auditoria: (consulta?: Consulta) => conConsulta(seccion('auditoria'), consulta),
} as const;

/** Rutas de las páginas de acceso (fuera del panel). */
export const rutasAcceso = {
  login: '/login',
  registro: '/registro',
  recuperar: '/recuperar-contrasena',
  restablecer: '/restablecer-contrasena',
} as const;
