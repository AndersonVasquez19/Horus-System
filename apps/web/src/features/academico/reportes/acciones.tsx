'use client';

import { Eye, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { ZonaImpresion, imprimirSoloZona } from '@/components/shared/ui/zona-impresion';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { VistaPreviaReporte } from './vista-previa';

type Formato = 'excel' | 'pdf';

interface AccionesReporteProps {
  filtros: string;
  vistaPrevia?: VistaPreviaReporte;
}

function ResumenVista({ vista }: { vista: VistaPreviaReporte }) {
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      {vista.resumen.map((item) => (
        <Card key={item.etiqueta} className="bg-muted/50 px-3 py-2 shadow-none">
          <p className="text-xs text-muted-foreground">{item.etiqueta}</p>
          <p className="text-sm font-semibold text-foreground tabular">{item.valor}</p>
        </Card>
      ))}
    </div>
  );
}

function TablaVista({ vista, escritorio }: { vista: VistaPreviaReporte; escritorio: boolean }) {
  return (
    <Table className={escritorio ? 'text-xs' : 'text-sm'}>
      <TableHeader className={cn('bg-muted font-semibold [&_th]:h-9 [&_th]:px-3 [&_th]:py-2', escritorio && 'sticky top-0 z-10')}>
        <TableRow className="hover:bg-transparent">
          {vista.cabeceras.map((c) => (
            <TableHead key={c} scope="col">{c}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="bg-card">
        {vista.filas.map((fila, idx) => (
          <TableRow key={idx} className="hover:bg-transparent">
            {fila.map((celda, cIdx) => (
              <TableCell key={cIdx} className="px-3 py-2">{celda}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function anexarParametro(query: string, clave: string, valor: string): string {
  const qs = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  qs.set(clave, valor);
  const texto = qs.toString();
  return texto ? `?${texto}` : '';
}

/**
 * Exportaciones del reporte académico y vista previa imprimible dentro de la misma página.
 */
export function AccionesReporte({ filtros, vistaPrevia }: AccionesReporteProps) {
  const puedeExcel = usePuede('reportes.exportar.excel');
  const puedePdf = usePuede('reportes.exportar.pdf');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [generando, setGenerando] = useState<Formato | null>(null);
  const [abierto, setAbierto] = useState(false);
  /** Fecha y hora en que se abrió la vista previa: va en el encabezado de la hoja impresa. */
  const [generadoEn, setGenerado] = useState('');

  function abrirVista() {
    setGenerado(new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date()));
    setAbierto(true);
  }

  async function exportar(formato: Formato) {
    setGenerando(formato);
    const destino = formato === 'excel' ? `academico/reportes/exportar/excel${filtros}` : `academico/reportes/exportar/pdf${anexarParametro(filtros, 'completo', '1')}`;

    const resultado = await descargar(destino);
    setGenerando(null);
    if (resultado.ok) mostrar(resultado.aviso ? 'aviso' : 'exito', resultado.aviso ?? 'Reporte generado con los filtros aplicados.');
    else mostrar('error', resultado.error.message);
  }

  return (
    <>
      {vistaPrevia ? (
        <Boton variante="secundario" icono={<Eye className="size-4" aria-hidden="true" />} onClick={abrirVista}>
          Vista previa
        </Boton>
      ) : null}
      {puedeExcel ? (
        <Boton
          variante="secundario"
          icono={<FileSpreadsheet className="size-4" aria-hidden="true" />}
          cargando={generando === 'excel'}
          disabled={generando !== null}
          onClick={() => void exportar('excel')}
        >
          Excel
        </Boton>
      ) : null}
      {puedePdf ? (
        <Boton
          variante="secundario"
          icono={<FileText className="size-4" aria-hidden="true" />}
          cargando={generando === 'pdf'}
          disabled={generando !== null}
          onClick={() => void exportar('pdf')}
        >
          PDF
        </Boton>
      ) : null}

      {vistaPrevia ? (
        <Dialogo
          abierto={abierto}
          titulo={`Vista previa · ${vistaPrevia.titulo}`}
          descripcion={vistaPrevia.subtitulo}
          ancho="lg"
          onCerrar={() => setAbierto(false)}
        >
          <div className="space-y-4">
            <ResumenVista vista={vistaPrevia} />
            <div className="max-h-96 overflow-auto rounded-control border border-border">
              <TablaVista vista={vistaPrevia} escritorio />
            </div>
            <div className="pie-acciones">
              <Boton variante="secundario" onClick={() => setAbierto(false)}>Cerrar</Boton>
              <Boton variante="secundario" icono={<Printer className="size-4" aria-hidden="true" />} onClick={imprimirSoloZona}>
                Imprimir
              </Boton>
            </div>
          </div>
        </Dialogo>
      ) : null}

      {vistaPrevia && abierto ? (
        <ZonaImpresion>
          <h1 className="text-xl font-bold text-foreground">{vistaPrevia.titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{vistaPrevia.subtitulo}</p>
          <p className="mb-4 text-xs text-muted-foreground">Generado el {generadoEn}</p>
          <div className="space-y-4">
            <ResumenVista vista={vistaPrevia} />
            <TablaVista vista={vistaPrevia} escritorio={false} />
          </div>
        </ZonaImpresion>
      ) : null}
    </>
  );
}
