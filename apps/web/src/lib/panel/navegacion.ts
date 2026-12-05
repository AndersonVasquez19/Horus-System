/**
 * Navegación del panel: única definición del menú lateral y de los atajos de la paleta ⌘K.
 * Es serializable (los íconos van por clave) porque se declara en el servidor y la pinta un componente de cliente.
 * Los permisos solo ocultan entradas; Laravel vuelve a comprobar cada operación.
 */
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { rutas } from './rutas';

/** Claves de ícono permitidas; el registro de componentes vive en `components/panel/iconos.ts`. */
export type IconoNavegacion =
  | 'inicio'
  | 'estudiantes'
  | 'matriculas'
  | 'nuevaMatricula'
  | 'certificados'
  | 'cursos'
  | 'convocatorias'
  | 'reportes'
  | 'reclamaciones'
  | 'asistente'
  | 'aprobaciones'
  | 'usuarios'
  | 'roles'
  | 'auditoria'
  | 'respaldo'
  | 'notificaciones'
  | 'perfil';

/** Cómo se decide que una entrada está activa respecto a la ruta actual. */
export type CoincidenciaRuta = 'exacta' | 'prefijo';

export interface ElementoNavegacion {
  /** Estable y único (kebab-case). También es la clave de su contador en `InsigniasNavegacion`. */
  id: string;
  etiqueta: string;
  href: string;
  icono: IconoNavegacion;
  /** Permisos que el usuario debe tener (todos). Vacío: visible para quien entra al panel. */
  permisosRequeridos?: readonly string[];
  /** Por defecto `'prefijo'`. La entrada de inicio usa `'exacta'`. */
  coincidencia?: CoincidenciaRuta;
  /** Palabras extra con las que la paleta ⌘K encuentra la entrada. */
  palabras?: string;
}

export interface GrupoNavegacion {
  id: string;
  /** Sin etiqueta, el grupo no lleva encabezado. */
  etiqueta?: string;
  elementos: readonly ElementoNavegacion[];
}

export type ModeloNavegacion = readonly GrupoNavegacion[];

/** Contadores pendientes junto a cada entrada (clave = `elemento.id`). */
export type InsigniasNavegacion = Partial<Record<string, number>>;

const etiquetaReclamaciones = RECLAMACIONES_EN_PANEL ? 'Reclamaciones' : 'Mensajes de contacto';
const palabrasReclamaciones = RECLAMACIONES_EN_PANEL ? 'reclamaciones libro quejas mensajes contacto' : 'mensajes contacto consultas';

export const NAVEGACION: ModeloNavegacion = [
  {
    id: 'general',
    elementos: [{ id: 'inicio', etiqueta: 'Inicio', href: rutas.inicio, icono: 'inicio', coincidencia: 'exacta', palabras: 'tablero inicio resumen' }],
  },
  {
    id: 'academico',
    etiqueta: 'Académico',
    elementos: [
      { id: 'matriculas', etiqueta: 'Matrículas', href: rutas.matriculas.listado(), icono: 'matriculas', permisosRequeridos: ['matriculas.ver'], palabras: 'matriculas inscripciones pagos saldo comprobantes cobros' },
      { id: 'convocatorias', etiqueta: 'Convocatorias', href: rutas.convocatorias.listado(), icono: 'convocatorias', permisosRequeridos: ['convocatorias.ver'], palabras: 'ediciones convocatorias horarios cupos' },
      { id: 'cursos', etiqueta: 'Cursos', href: rutas.cursos.listado(), icono: 'cursos', permisosRequeridos: ['cursos.ver'], palabras: 'cursos catalogo publicacion' },
      { id: 'estudiantes', etiqueta: 'Estudiantes', href: rutas.estudiantes.listado(), icono: 'estudiantes', permisosRequeridos: ['estudiantes.ver'], palabras: 'estudiantes alumnos dni' },
      { id: 'certificados', etiqueta: 'Certificados', href: rutas.certificados.listado(), icono: 'certificados', permisosRequeridos: ['certificados.ver'], palabras: 'certificados diplomas codigo' },
    ],
  },
  {
    id: 'gestion',
    etiqueta: 'Gestión',
    elementos: [
      { id: 'reportes', etiqueta: 'Reportes', href: rutas.reportes(), icono: 'reportes', permisosRequeridos: ['reportes.ver'], palabras: 'reportes excel pdf recaudacion caja pagos' },
      { id: 'reclamaciones', etiqueta: etiquetaReclamaciones, href: rutas.reclamaciones.listado(), icono: 'reclamaciones', permisosRequeridos: ['reclamaciones.ver'], palabras: palabrasReclamaciones },
      { id: 'asistente', etiqueta: 'Asistente virtual', href: rutas.asistente(), icono: 'asistente', permisosRequeridos: ['asistente.ver'], palabras: 'asistente virtual chatbot ia horus' },
    ],
  },
  {
    id: 'administracion',
    etiqueta: 'Administración',
    elementos: [
      { id: 'usuarios', etiqueta: 'Usuarios', href: rutas.usuarios(), icono: 'usuarios', permisosRequeridos: ['usuarios.ver'], palabras: 'usuarios cuentas personal' },
      { id: 'roles', etiqueta: 'Roles y permisos', href: rutas.roles, icono: 'roles', permisosRequeridos: ['roles.ver'], palabras: 'roles permisos seguridad accesos' },
      { id: 'auditoria', etiqueta: 'Historial de actividad', href: rutas.auditoria(), icono: 'auditoria', permisosRequeridos: ['auditoria.ver'], palabras: 'historial actividad auditoria registros' },
      { id: 'respaldo', etiqueta: 'Exportar datos', href: rutas.respaldo, icono: 'respaldo', permisosRequeridos: ['respaldo.ver'], palabras: 'exportar datos respaldo copias salud' },
    ],
  },
];

/**
 * Atajos de la paleta ⌘K que no están en el menú lateral. «Aprobaciones» no figura en el menú por decisión del
 * propietario (03/12/2026), pero sigue siendo alcanzable desde aquí, el tablero y las notificaciones.
 */
export const ATAJOS_EXTRA: readonly ElementoNavegacion[] = [
  { id: 'nueva-matricula', etiqueta: 'Nueva matrícula', href: rutas.matriculas.nueva(), icono: 'nuevaMatricula', permisosRequeridos: ['matriculas.crear'], palabras: 'nueva matricula inscribir pago comprobante' },
  { id: 'aprobaciones', etiqueta: 'Aprobaciones', href: rutas.aprobaciones(), icono: 'aprobaciones', permisosRequeridos: ['aprobaciones.ver'], palabras: 'aprobaciones solicitudes compras' },
  { id: 'notificaciones', etiqueta: 'Notificaciones', href: rutas.notificaciones, icono: 'notificaciones', palabras: 'notificaciones avisos alertas' },
  { id: 'perfil', etiqueta: 'Mi perfil', href: rutas.perfil, icono: 'perfil', palabras: 'perfil cuenta contrasena 2fa sesiones' },
];

/** Deja solo las entradas cuyos permisos tiene el usuario y descarta los grupos vacíos. */
export function filtrarNavegacion(modelo: ModeloNavegacion, permisos: readonly string[]): ModeloNavegacion {
  const concedidos = new Set(permisos);
  return modelo
    .map((grupo) => ({ ...grupo, elementos: grupo.elementos.filter((el) => (el.permisosRequeridos ?? []).every((p) => concedidos.has(p))) }))
    .filter((grupo) => grupo.elementos.length > 0);
}

/** Todas las entradas alcanzables desde la paleta ⌘K para estos permisos: el menú y los atajos extra. */
export function atajosPaleta(permisos: readonly string[]): ElementoNavegacion[] {
  const concedidos = new Set(permisos);
  const permitido = (el: ElementoNavegacion) => (el.permisosRequeridos ?? []).every((p) => concedidos.has(p));
  return [...NAVEGACION.flatMap((g) => g.elementos), ...ATAJOS_EXTRA].filter(permitido);
}

/** ¿Está activa la entrada para esta ruta? */
export function estaActiva(elemento: ElementoNavegacion, ruta: string): boolean {
  if (elemento.coincidencia === 'exacta') return ruta === elemento.href;
  return ruta === elemento.href || ruta.startsWith(`${elemento.href}/`);
}
