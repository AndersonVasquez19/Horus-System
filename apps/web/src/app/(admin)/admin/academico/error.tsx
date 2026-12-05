'use client';

import { ErrorRutaPanel } from '@/components/panel/error-ruta';
import { rutas } from '@/lib/panel/rutas';

export default function AcademicoError({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  return <ErrorRutaPanel error={error} reintentar={retry ?? reset} volver={rutas.inicio} />;
}
