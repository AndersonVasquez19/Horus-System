import { redirect } from 'next/navigation';
import { rutas } from '@/lib/panel/rutas';

/** Redirección desde el antiguo acceso de deudores hacia Matrículas con saldo pendiente. */
export default function PagosDeudoresRetiradaPage() {
  redirect(rutas.matriculas.listado({ estado_cobro: 'con_saldo' }));
}
