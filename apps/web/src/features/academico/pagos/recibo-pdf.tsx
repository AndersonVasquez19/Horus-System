'use client';

import { FileText } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';

/** Descarga el recibo / estado de cuenta en PDF de la obligación (`pagos.ver`). */
export function BotonReciboPdf({ identificador }: { identificador: string }) {
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const puede = usePuede('pagos.ver');
  const [ocupado, setOcupado] = useState(false);
  if (!puede) return null;

  async function bajar() {
    setOcupado(true);
    const r = await descargar(`academico/pagos/obligaciones/${identificador}/recibo`, 'GET');
    setOcupado(false);
    if (!r.ok) mostrar('error', r.error.message);
  }

  return (
    <Boton variante="secundario" icono={<FileText aria-hidden="true" />} cargando={ocupado} onClick={() => void bajar()}>
      Recibo PDF
    </Boton>
  );
}
