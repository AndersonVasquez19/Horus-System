import type { ReactNode } from 'react';
import { PanelShell } from '@/components/shared/panel-shell';
import type { ModeloNavegacion } from '@/components/shared/panel-tipos';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';

// Navegación limpia y sin duplicados de la barra superior (Buscar -> Ctrl+K, Notificaciones -> campana, Perfil -> menú usuario).
const NAVEGACION: ModeloNavegacion = [
  {
    id: 'general',
    elementos: [
      { id: 'inicio', etiqueta: 'Inicio', href: '/admin/academico', icono: 'inicio', coincidencia: 'exacta' },
    ],
  },
  {
    id: 'operacion',
    etiqueta: 'Operación académica',
    elementos: [
      { id: 'estudiantes', etiqueta: 'Estudiantes', href: '/admin/academico/estudiantes', icono: 'personas', permisosRequeridos: ['estudiantes.ver'] },
      { id: 'matriculas', etiqueta: 'Matrículas', href: '/admin/academico/matriculas', icono: 'matriculas', permisosRequeridos: ['matriculas.ver'] },
      { id: 'certificados', etiqueta: 'Certificados', href: '/admin/academico/certificados', icono: 'certificados', permisosRequeridos: ['certificados.ver'] },
    ],
  },
  {
    id: 'oferta',
    etiqueta: 'Oferta académica',
    elementos: [
      { id: 'cursos', etiqueta: 'Cursos', href: '/admin/academico/cursos', icono: 'cursos', permisosRequeridos: ['cursos.ver'] },
      { id: 'convocatorias', etiqueta: 'Convocatorias', href: '/admin/academico/convocatorias', icono: 'ediciones', permisosRequeridos: ['convocatorias.ver'] },
    ],
  },
  {
    id: 'atencion',
    etiqueta: 'Reportes y atención',
    elementos: [
      { id: 'reportes', etiqueta: 'Reportes', href: '/admin/academico/reportes', icono: 'reportes', permisosRequeridos: ['reportes.ver'] },
      // «Aprobaciones» no figura en el menú (decisión del propietario, 03/12/2026): con un solo admin y el umbral de reversos
      // en 0 no hay flujo que la use. La página sigue en /admin/academico/aprobaciones; el tablero y las notificaciones
      // enlazan a ella cuando hay solicitudes pendientes.
      { id: 'reclamaciones', etiqueta: RECLAMACIONES_EN_PANEL ? 'Reclamaciones' : 'Mensajes de contacto', href: '/admin/academico/reclamaciones', icono: 'reclamaciones', permisosRequeridos: ['reclamaciones.ver'] },
      { id: 'asistente', etiqueta: 'Asistente virtual', href: '/admin/academico/asistente', icono: 'asistente', permisosRequeridos: ['asistente.ver'] },
    ],
  },
  {
    id: 'administracion',
    etiqueta: 'Administración',
    elementos: [
      { id: 'usuarios', etiqueta: 'Usuarios', href: '/admin/academico/usuarios', icono: 'usuarios', permisosRequeridos: ['usuarios.ver'] },
      { id: 'roles', etiqueta: 'Roles y permisos', href: '/admin/academico/roles', icono: 'seguridad', permisosRequeridos: ['roles.ver'] },
      { id: 'auditoria', etiqueta: 'Historial de actividad', href: '/admin/academico/auditoria', icono: 'auditoria', permisosRequeridos: ['auditoria.ver'] },
      { id: 'respaldo', etiqueta: 'Exportar datos', href: '/admin/academico/respaldo', icono: 'respaldo', permisosRequeridos: ['respaldo.ver'] },
    ],
  },
];

export default function AcademicoLayout({ children }: { children: ReactNode }) {
  return (
    <PanelShell tono="academico" titulo="Gestión académica" navegacion={NAVEGACION}>
      {children}
    </PanelShell>
  );
}
