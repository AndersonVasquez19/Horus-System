import { redirect } from 'next/navigation';
import { rutas } from '@/lib/panel/rutas';

/** Redirección desde la antigua bandeja de comprobantes hacia Matrículas. */
export default function PagosComprobantesRetiradaPage() {
  redirect(rutas.matriculas.listado());
}
