import { redirect } from 'next/navigation';

/** Redirección desde la antigua bandeja de comprobantes hacia Matrículas. */
export default function PagosComprobantesRetiradaPage() {
  redirect('/admin/academico/matriculas');
}
