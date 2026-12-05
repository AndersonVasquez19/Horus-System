import { redirect } from 'next/navigation';
import { rutas } from '@/lib/panel/rutas';

/**
 * La sección independiente de Pagos se retiró: los pagos, saldos pendientes y comprobantes
 * se gestionan directamente en Matrículas y en la ficha de cada Estudiante.
 */
export default function PagosRetiradaPage() {
  redirect(rutas.matriculas.listado());
}
