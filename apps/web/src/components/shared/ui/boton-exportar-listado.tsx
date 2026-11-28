'use client';

import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from './avisos';
import { Boton } from './boton';

interface BotonExportarListadoProps {
  /** Ruta relativa a `/api/bff/panel/`, p. ej. `academico/estudiantes/exportar`. */
  ruta: string;
  /** Cadena de filtros actual (empieza por `?` o vacío), sin `page`/`per_page`. */
  filtros?: string;
  /** Permiso requerido para ver el botón. */
  permiso: string;
}

function urlExcel(ruta: string, filtros: string): string {
  const qs = new URLSearchParams(filtros.startsWith('?') ? filtros.slice(1) : filtros);
  qs.set('formato', 'xlsx');
  return `${ruta}?${qs.toString()}`;
}

/** Botón «Exportar Excel» reutilizable en todos los listados del panel. */
export function BotonExportarListado({ ruta, filtros = '', permiso }: BotonExportarListadoProps) {
  const puede = usePuede(permiso);
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  if (!puede) return null;

  async function exportar() {
    setCargando(true);
    const resultado = await descargar(urlExcel(ruta, filtros));
    setCargando(false);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    if (resultado.aviso) {
      mostrar('exito', resultado.aviso);
    } else {
      mostrar('exito', 'Exportación Excel generada con los filtros actuales.');
    }
  }

  return (
    <Boton
      variante="secundario"
      icono={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
      cargando={cargando}
      disabled={cargando}
      onClick={() => void exportar()}
    >
      Exportar Excel
    </Boton>
  );
}
