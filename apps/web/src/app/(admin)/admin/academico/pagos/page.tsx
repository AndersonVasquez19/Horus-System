import { redirect } from 'next/navigation';

/**
 * La sección independiente de Pagos se retiró: los pagos, saldos pendientes y comprobantes
 * se gestionan directamente en Matrículas y en la ficha de cada Estudiante.
 */
export default function PagosRetiradaPage() {
  redirect('/admin/academico/matriculas');
}
