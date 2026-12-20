import { BadgeCheck, CircleHelp, CloudOff, OctagonX, type LucideIcon } from 'lucide-react';
import type { ResultadoVerificacion } from '@/lib/verificacion-certificado';

export type EstadoVerificacion = ResultadoVerificacion['estado'];

interface Aspecto {
  titulo: string;
  subtitulo: string;
  Icono: LucideIcon;
  /** Colores del sello y del rótulo (el color nunca va solo: siempre hay icono y texto). */
  tono: { texto: string; fondo: string; anillo: string; filete: string };
}

/** Texto y tono de cada estado de la verificación. */
export const ASPECTO: Record<EstadoVerificacion, Aspecto> = {
  valido: {
    titulo: 'Certificado válido',
    subtitulo: 'Horus Group emitió este certificado y sigue vigente.',
    Icono: BadgeCheck,
    tono: { texto: 'text-[#146c3a]', fondo: 'bg-[#ecf8f1]', anillo: 'border-[#146c3a]/30', filete: 'bg-[#1f9d55]' },
  },
  anulado: {
    titulo: 'Certificado anulado',
    subtitulo: 'Este certificado ya no tiene validez.',
    Icono: OctagonX,
    tono: { texto: 'text-[#a8251a]', fondo: 'bg-[#fdf0ef]', anillo: 'border-[#a8251a]/30', filete: 'bg-[#c9342a]' },
  },
  no_encontrado: {
    titulo: 'No encontramos este certificado',
    subtitulo: 'No hay ningún certificado de Horus Group con este código.',
    Icono: CircleHelp,
    tono: { texto: 'text-[#46546a]', fondo: 'bg-[#f1f4f8]', anillo: 'border-[#46546a]/30', filete: 'bg-[#8792a3]' },
  },
  no_disponible: {
    titulo: 'No pudimos consultar ahora',
    subtitulo: 'El servicio de verificación no respondió. Esto no significa que el certificado sea inválido.',
    Icono: CloudOff,
    tono: { texto: 'text-[#8a4b05]', fondo: 'bg-[#fff6e5]', anillo: 'border-[#8a4b05]/30', filete: 'bg-[#e0950f]' },
  },
};
