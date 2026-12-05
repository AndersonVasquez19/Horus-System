import { DM_Sans, Sora } from 'next/font/google';

/**
 * Tipografía exclusiva de la portada (mejora del hero, 05/12/2026): Sora para el titular y DM Sans para el texto.
 * Se exponen como variables CSS que solo aplica la sección de portada; el resto del sitio sigue con Montserrat y Poppins.
 */
export const sora = Sora({
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
  variable: '--fuente-portada-titulo',
});

export const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--fuente-portada-texto',
});
