import { redirect } from 'next/navigation';

/** Redirección desde el antiguo acceso de pagos completos hacia Matrículas pagadas. */
export default function PagosCompletosRetiradaPage() {
  redirect('/admin/academico/matriculas?estado_cobro=pagada');
}
