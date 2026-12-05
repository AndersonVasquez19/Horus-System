import { redirect } from 'next/navigation';
import { rutas } from '@/lib/panel/rutas';

export const instant = false;

/** Redirección desde un enlace histórico de obligación hacia el listado de Matrículas. */
export default function PagoDetalleRetiradoPage() {
  redirect(rutas.matriculas.listado());
}
