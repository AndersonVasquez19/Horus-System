/**
 * Interruptor de visibilidad del área «Tecnologías» (servicios tecnológicos y
 * cotizaciones) en la web pública. Está oculta por decisión del propietario
 * (20/11/2026); no se borró nada. Para reactivarla basta con cambiar a `true`.
 */
export const TECNOLOGIAS_VISIBLES = false;

/**
 * Interruptor de visibilidad de la sección «Reclamaciones» del panel.
 * Activado por autorización del propietario (02/12/2026) junto con el Libro Virtual (`LRV-HORUS-2026-001`).
 */
export const RECLAMACIONES_EN_PANEL: boolean = true;

/** Casillas de «Roles y permisos» que solo sirven al libro. Ocultarlas no quita el permiso a quien ya lo tiene. */
export const permisoVisible = (clave: string): boolean => RECLAMACIONES_EN_PANEL || clave !== 'reclamaciones.responder';
