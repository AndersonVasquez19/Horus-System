import type { Metadata } from 'next';
import { EstadoNoEncontrado } from '@/components/panel/estados-vista';
import { rutas } from '@/lib/panel/rutas';

export const metadata: Metadata = { title: 'Página no encontrada · Gestión académica' };

export default function AcademicoNotFound() {
  return <EstadoNoEncontrado volver={rutas.inicio} />;
}
