export interface CursoPublico {
  id: number;
  slug: string;
  titulo: string;
  resumen: string;
  descripcion: string | null;
  modalidad: 'presencial' | 'virtual' | 'semipresencial';
  duracion: string | null;
  inicio: string | null;
  horario: string | null;
  certificacion: string | null;
  temario: string | null;
  imagen_url: string | null;
  vigente_hasta: string | null;
}

export interface Paginacion<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
  links: Array<{ url: string | null; label: string; active: boolean }>;
}

export interface SharedProps {
  [key: string]: unknown;
  auth: {
    user: {
      id: number;
      name: string;
      email: string;
      estado: string;
      roles: string[];
      permissions: string[];
    } | null;
  };
  flash: {
    success?: string | null;
    error?: string | null;
    info?: string | null;
  };
  app: {
    name: string;
    whatsapp: string;
  };
}
