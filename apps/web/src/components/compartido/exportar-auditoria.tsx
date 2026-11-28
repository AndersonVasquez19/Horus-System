'use client';

import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton, type TonoUi } from '@/components/shared/ui/boton';

function urlExcel(filtros: string): string {
  const qs = new URLSearchParams(filtros.startsWith('?') ? filtros.slice(1) : filtros);
  qs.set('formato', 'xlsx');
  return `compartido/auditoria/exportar?${qs.toString()}`;
}

/** Descarga del historial con los filtros vigentes en Excel (`auditoria.exportar`). */
export function ExportarAuditoria({ tono, filtros }: { tono: TonoUi; filtros: string }) {
  const puede = usePuede('auditoria.exportar');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [exportando, setExportando] = useState(false);

  if (!puede) return null;

  async function exportar() {
    setExportando(true);
    const resultado = await descargar(urlExcel(filtros));
    setExportando(false);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    if (resultado.aviso) mostrar('exito', resultado.aviso);
    else mostrar('exito', 'Historial exportado en Excel con los filtros aplicados.');
  }

  return (
    <Boton tono={tono} variante="secundario" icono={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />} cargando={exportando} disabled={exportando} onClick={() => void exportar()}>
      Exportar Excel
    </Boton>
  );
}
