/**
 * Búsqueda global (`GET academico/busqueda`): la usa la paleta ⌘K (también con la tecla «/»). Laravel devuelve solo los
 * grupos que el rol puede ver, hasta 5 resultados por grupo; aquí se decide el orden, el destino de cada resultado y
 * el listado completo de cada grupo.
 */
import { rutas } from '@/lib/panel/rutas';

/** Mínimo de caracteres para buscar en el servidor. */
export const MINIMO_BUSQUEDA = 2;
/** Máximo que admite Laravel (`BusquedaAcademica::MAX`). */
export const MAXIMO_BUSQUEDA = 100;

interface Coincidencia {
  texto: string;
  detalle: string;
}

export interface GruposBusqueda {
  estudiantes?: (Coincidencia & { id: number })[];
  cursos?: (Coincidencia & { id: number })[];
  matriculas?: (Coincidencia & { id: number })[];
  /** Convocatorias: la API conserva el nombre antiguo del grupo. */
  ediciones?: (Coincidencia & { identificador: string })[];
  pagos?: (Coincidencia & { identificador: string; matricula_id?: number | null })[];
  certificados?: (Coincidencia & { codigo: string })[];
  reclamaciones?: (Coincidencia & { identificador: string })[];
}

export interface ResultadoBusqueda extends Coincidencia {
  clave: string;
  href: string;
}

export interface GrupoResultados {
  id: keyof GruposBusqueda;
  titulo: string;
  /** Listado completo con la misma búsqueda. */
  verTodos: string;
  items: ResultadoBusqueda[];
}

/** Resultados agrupados, con su destino, en el orden en que se muestran. Omite los grupos vacíos. */
export function agruparResultados(g: GruposBusqueda, q = ''): GrupoResultados[] {
  const grupos: GrupoResultados[] = [
    {
      id: 'estudiantes',
      titulo: 'Estudiantes',
      verTodos: rutas.estudiantes.listado({ busqueda: q }),
      items: (g.estudiantes ?? []).map((e) => ({ ...e, clave: `e-${e.id}`, href: rutas.estudiantes.ficha(e.id) })),
    },
    {
      id: 'matriculas',
      titulo: 'Matrículas',
      verTodos: rutas.matriculas.listado({ busqueda: q }),
      items: (g.matriculas ?? []).map((m) => ({ ...m, clave: `m-${m.id}`, href: rutas.matriculas.detalle(m.id) })),
    },
    {
      id: 'cursos',
      titulo: 'Cursos',
      verTodos: rutas.cursos.listado({ busqueda: q }),
      items: (g.cursos ?? []).map((c) => ({ ...c, clave: `c-${c.id}`, href: rutas.cursos.ficha(c.id) })),
    },
    {
      id: 'ediciones',
      titulo: 'Convocatorias',
      verTodos: rutas.convocatorias.listado({ busqueda: q }),
      items: (g.ediciones ?? []).map((c) => ({ ...c, clave: `v-${c.identificador}`, href: rutas.convocatorias.detalle(c.identificador) })),
    },
    {
      id: 'pagos',
      titulo: 'Pagos',
      verTodos: rutas.matriculas.listado({ busqueda: q }),
      items: (g.pagos ?? []).map((p, i) => ({
        ...p,
        clave: `p-${p.identificador}-${i}`,
        href: p.matricula_id ? rutas.matriculas.detalle(p.matricula_id) : rutas.matriculas.listado(),
      })),
    },
    {
      id: 'certificados',
      titulo: 'Certificados',
      verTodos: rutas.certificados.listado({ busqueda: q }),
      items: (g.certificados ?? []).map((c) => ({ ...c, clave: `k-${c.codigo}`, href: rutas.certificados.listado({ busqueda: c.codigo }) })),
    },
    {
      id: 'reclamaciones',
      titulo: 'Reclamaciones',
      verTodos: rutas.reclamaciones.listado({ busqueda: q }),
      items: (g.reclamaciones ?? []).map((r) => ({ ...r, clave: `r-${r.identificador}`, href: rutas.reclamaciones.detalle(r.identificador) })),
    },
  ];
  return grupos.filter((grupo) => grupo.items.length > 0);
}
