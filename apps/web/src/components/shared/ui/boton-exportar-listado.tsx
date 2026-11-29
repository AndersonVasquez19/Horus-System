'use client';

import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from './avisos';
import { Boton } from './boton';

interface BotonExportarListadoProps {
  /** Ruta relativa a `/api/bff/panel/`, p. ej. `academico/estudiantes/exportar`. */
  ruta: string;
  /** Ruta PDF opcional relativa a `/api/bff/panel/`, p. ej. `academico/estudiantes/pdf`. */
  rutaPdf?: string;
  /** Cadena de filtros actual (empieza por `?` o vacío), sin `page`/`per_page`. */
  filtros?: string;
  /** Permiso requerido para ver los botones. */
  permiso: string;
  /** Etiqueta del botón Excel (por defecto «Excel» cuando hay PDF, o «Exportar Excel»). */
  etiquetaExcel?: string;
  /** Etiqueta del botón PDF (por defecto «PDF»). */
  etiquetaPdf?: string;
}

function urlConFiltros(ruta: string, filtros: string, formato?: 'xlsx'): string {
  const qs = new URLSearchParams(filtros.startsWith('?') ? filtros.slice(1) : filtros);
  if (formato) qs.set('formato', formato);
  const texto = qs.toString();
  return texto ? `${ruta}?${texto}` : ruta;
}

/** Botones «Excel» y (opcionalmente) «PDF» reutilizables en listados y fichas del panel. */
export function BotonExportarListado({
  ruta,
  rutaPdf,
  filtros = '',
  permiso,
  etiquetaExcel,
  etiquetaPdf = 'PDF',
}: BotonExportarListadoProps) {
  const puede = usePuede(permiso);
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState<'excel' | 'pdf' | null>(null);

  if (!puede) return null;

  async function exportar(tipo: 'excel' | 'pdf') {
    const destino = tipo === 'excel' ? urlConFiltros(ruta, filtros, 'xlsx') : urlConFiltros(rutaPdf ?? '', filtros);
    setCargando(tipo);
    const resultado = await descargar(destino);
    setCargando(null);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    if (resultado.aviso) {
      mostrar('exito', resultado.aviso);
    } else {
      mostrar('exito', tipo === 'excel' ? 'Archivo Excel generado con los filtros actuales.' : 'Reporte PDF generado con los filtros actuales.');
    }
  }

  const textoExcel = etiquetaExcel ?? (rutaPdf ? 'Excel' : 'Exportar Excel');

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <Boton
        variante="secundario"
        icono={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
        cargando={cargando === 'excel'}
        disabled={cargando !== null}
        onClick={() => void exportar('excel')}
      >
        {textoExcel}
      </Boton>
      {rutaPdf ? (
        <Boton
          variante="secundario"
          icono={<FileText className="h-4 w-4" aria-hidden="true" />}
          cargando={cargando === 'pdf'}
          disabled={cargando !== null}
          onClick={() => void exportar('pdf')}
        >
          {etiquetaPdf}
        </Boton>
      ) : null}
    </div>
  );
}
