/**
 * Contenido de la página de inicio (rediseño del 04/12/2026). Todo sale de textos ya publicados en la web
 * (Quiénes somos, Educación, Asesoramiento) y de PRODUCT.md; no hay cifras, precios ni promesas nuevas.
 * La web pública se presenta como empresa educativa: aquí no hay servicios tecnológicos (ver `TECNOLOGIAS_VISIBLES`).
 */

export interface AreaFormacion {
  id: string;
  titulo: string;
  descripcion: string;
  href: string;
  accion: string;
  imagen: string;
  posicion: string;
}

export const AREAS_FORMACION: AreaFormacion[] = [
  {
    id: 'cursos',
    titulo: 'Cursos',
    descripcion:
      'Cursos independientes en modalidad presencial, semipresencial y virtual, con certificación física y digital.',
    href: '/educacion/cursos',
    accion: 'Ver cursos disponibles',
    imagen: '/images/capacitaciones/certificaciones-profesionales.jpg',
    posicion: 'center 45%',
  },
  {
    id: 'capacitaciones',
    titulo: 'Capacitaciones',
    descripcion:
      'Programas para los equipos de empresas e instituciones, y capacitaciones personales y grupales adaptadas a tus necesidades.',
    href: '/educacion/capacitaciones',
    accion: 'Conocer las capacitaciones',
    imagen: '/images/galeria/practicas de primeros auxilios/imagen 1.jpg',
    posicion: 'center 70%',
  },
  {
    id: 'asesoramiento',
    titulo: 'Asesoramiento educativo',
    descripcion:
      'Te ayudamos a estructurar, redactar y finalizar tu tesis o trabajo de grado con rigor académico y claridad.',
    href: '/educacion/asesoramiento',
    accion: 'Ver el asesoramiento',
    imagen: '/images/asesoramiento/asesoramiento-educativo.jpg',
    posicion: 'center',
  },
];

/** Los cuatro programas de la página de Capacitaciones, resumidos (sin las viñetas de garantías). */
export const PROGRAMAS_CAPACITACION: { titulo: string; descripcion: string }[] = [
  {
    titulo: 'Capacitaciones empresariales',
    descripcion:
      'Programas diseñados para los colaboradores de tu empresa o institución, al día con las competencias que exige el mercado.',
  },
  {
    titulo: 'Formación personalizada',
    descripcion: 'Capacitaciones personales y grupales adaptadas a tus necesidades educativas, profesionales y laborales.',
  },
  {
    titulo: 'Certificaciones profesionales',
    descripcion:
      'Actualiza tus conocimientos y experiencia mediante exámenes de certificación en distintas áreas profesionales.',
  },
  {
    titulo: 'Convenios institucionales',
    descripcion: 'Alianzas interinstitucionales para un trabajo conjunto, con beneficios compartidos y oportunidades de crecimiento.',
  },
];

export const BENEFICIOS: { titulo: string; texto: string }[] = [
  {
    titulo: 'Desarrollo de habilidades',
    texto: 'Sesiones teóricas y prácticas para poner en uso lo que aprendes.',
  },
  {
    titulo: 'Aprendizaje continuo',
    texto: 'Cursos y capacitaciones para seguir actualizándote a lo largo de tu carrera.',
  },
  {
    titulo: 'Orientación al crecimiento profesional',
    texto: 'Certificación física y digital que puedes sumar a tu trayectoria.',
  },
  {
    titulo: 'Acompañamiento educativo',
    texto: 'Te orientamos para elegir el curso, la capacitación o el asesoramiento que necesitas.',
  },
];

/** Cómo inscribirse: el canal real es el contacto directo (WhatsApp o formulario de Contactos). */
export const PASOS_INSCRIPCION: { titulo: string; texto: string }[] = [
  { titulo: 'Elige tu curso', texto: 'Revisa los cursos publicados y su modalidad.' },
  { titulo: 'Escríbenos', texto: 'Por WhatsApp o desde la página de Contactos.' },
  { titulo: 'Coordina tu matrícula', texto: 'Te indicamos los pasos para inscribirte.' },
];
