import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarRange,
  ClipboardCheck,
  GraduationCap,
  History,
  Inbox,
  LayoutDashboard,
  MessageSquareWarning,
  ShieldCheck,
  UserCircle,
  UserCog,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { IconoNavegacion } from '@/lib/panel/navegacion';

/**
 * Componente de cada clave de ícono de `lib/panel/navegacion.ts`. El modelo lleva la clave (serializable) y no el
 * componente, porque se declara en el servidor y lo pintan componentes de cliente.
 */
export const ICONOS_NAVEGACION: Record<IconoNavegacion, LucideIcon> = {
  inicio: LayoutDashboard,
  estudiantes: Users,
  matriculas: GraduationCap,
  nuevaMatricula: UserPlus,
  certificados: Award,
  cursos: BookOpen,
  convocatorias: CalendarRange,
  reportes: BarChart3,
  reclamaciones: MessageSquareWarning,
  mensajes: Inbox,
  asistente: Bot,
  aprobaciones: ClipboardCheck,
  usuarios: UserCog,
  roles: ShieldCheck,
  auditoria: History,
  notificaciones: Bell,
  perfil: UserCircle,
};
