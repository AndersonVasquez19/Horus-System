import { Award } from 'lucide-react';
import Link from 'next/link';
import { MenuFilaCertificado } from '@/features/academico/certificados/acciones';
import { EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { Button } from '@/components/ui/button';
import type { CertificadoResumen } from '@/features/academico/tipos';
import { fecha, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

const COLUMNAS: readonly ColumnaTabla<CertificadoResumen>[] = [
  { id: 'codigo', cabecera: 'Código', principal: true, celda: (c) => <span className="font-panel-mono font-medium">{c.codigo}</span> },
  { id: 'curso', cabecera: 'Curso', celda: (c) => c.curso.nombre },
  { id: 'estado', cabecera: 'Estado', celda: (c) => <EtiquetaEstado dominio="certificado" valor={c.estado} /> },
  { id: 'emitido', cabecera: 'Emitido', celda: (c) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(c.emitido_en)}</span> },
];

/** Pestaña «Certificados»: los emitidos a nombre del estudiante, también los anulados. */
export function CertificadosEstudiante({ estudianteId, certificados, total }: { estudianteId: number; certificados: CertificadoResumen[]; total: number }) {
  const recorte = total > certificados.length ? ` Se muestran los ${certificados.length} más recientes.` : '';
  return (
    <Seccion
      id="estudiante-certificados"
      titulo="Certificados"
      descripcion={`${plural(total, 'certificado')} en total, incluidos los anulados.${recorte}`}
      acciones={
        total > 0 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={rutas.certificados.listado({ estudiante_id: estudianteId })}>
              <Award aria-hidden="true" /> Ver en Certificados
            </Link>
          </Button>
        ) : null
      }
      sinRelleno
    >
      {certificados.length === 0 ? (
        <EstadoVacio integrado titulo="Todavía no tiene certificados" texto="Se emiten desde cada matrícula o desde la convocatoria, cuando cumple las condiciones." />
      ) : (
        <div className="border-t border-border">
          <TablaDatos
            plana
            titulo="Certificados del estudiante"
            columnas={COLUMNAS}
            filas={certificados}
            clave={(c) => c.identificador}
            acciones={(c) => <MenuFilaCertificado certificado={{ identificador: c.identificador, codigo: c.codigo, estado: c.estado }} soloLectura />}
            anchoMinimo="40rem"
          />
        </div>
      )}
    </Seccion>
  );
}
