import { redirect } from 'next/navigation';
import { rutas } from '@/lib/panel/rutas';

/** Redirección desde el antiguo acceso de pagos completos hacia Matrículas pagadas. */
export default function PagosCompletosRetiradaPage() {
  redirect(rutas.matriculas.listado({ estado_cobro: 'pagada' }));
}
