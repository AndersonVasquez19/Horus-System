import type { Metadata } from 'next';
import { EstadoNoEncontrado } from '@/components/panel/estados-vista';
import { rutas } from '@/lib/panel/rutas';

export const metadata: Metadata = { title: 'Página no encontrada · Panel administrativo' };

export default function AdminNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <EstadoNoEncontrado volver={rutas.inicio} />
      </div>
    </div>
  );
}
