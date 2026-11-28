import { redirect } from 'next/navigation';

/** Redirección desde el antiguo acceso de deudores hacia Matrículas con saldo pendiente. */
export default function PagosDeudoresRetiradaPage() {
  redirect('/admin/academico/matriculas?estado_cobro=pendiente');
}
