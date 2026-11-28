import { redirect } from 'next/navigation';

export const instant = false;

/** Redirección desde un enlace histórico de obligación hacia el listado de Matrículas. */
export default function PagoDetalleRetiradoPage() {
  redirect('/admin/academico/matriculas');
}
