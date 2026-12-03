import { Award } from 'lucide-react';
import Link from 'next/link';
import { AccionesFilaCertificado } from '@/components/academico/acciones-certificado';
import { BloqueFicha, CLASE_ENLACE_BOTON, VacioFicha } from '@/components/shared/ficha/bloque';
import { Insignia } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { CertificadoResumen } from '@/features/academico/tipos';
import { fecha, numero } from '@/lib/panel/formato';

/** Pestaña «Certificados»: los emitidos a nombre del estudiante, también los anulados. */
export function CertificadosEstudiante({ estudianteId, certificados, total }: { estudianteId: number; certificados: CertificadoResumen[]; total: number }) {
  return (
    <BloqueFicha
      id="estudiante-certificados"
      titulo="Certificados"
      descripcion={`${numero(total)} en total, incluidos los anulados.${total > certificados.length ? ` Se muestran los ${numero(certificados.length)} más recientes.` : ''}`}
      acciones={
        total > 0 ? (
          <Link href={`/admin/academico/certificados?estudiante_id=${estudianteId}`} className={CLASE_ENLACE_BOTON}>
            <Award className="h-4 w-4" aria-hidden="true" /> Ver en Certificados
          </Link>
        ) : null
      }
      sinRelleno
    >
      {certificados.length === 0 ? (
        <VacioFicha
          icono={<Award className="h-6 w-6" aria-hidden="true" />}
          titulo="Todavía no tiene certificados"
          texto="Se emiten desde cada matrícula o desde la convocatoria, cuando cumple las condiciones."
        />
      ) : (
        <Tabla plana accionesFijas titulo="Certificados del estudiante" columnas={['Código', 'Curso', 'Estado', 'Emitido', { texto: 'Acciones', derecha: true }]}>
          {certificados.map((cert) => (
            <tr key={cert.identificador} className="hover:bg-academico-50/50">
              <td className="whitespace-nowrap px-5 py-3.5 font-mono text-sm font-semibold text-panel-text">{cert.codigo}</td>
              <td className="px-5 py-3.5 text-sm text-panel-text">{cert.curso.nombre}</td>
              <td className="whitespace-nowrap px-5 py-3.5">
                <Insignia color={cert.estado === 'emitido' ? 'verde' : 'rojo'}>{cert.estado_etiqueta}</Insignia>
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-xs text-panel-muted">{fecha(cert.emitido_en)}</td>
              <td className="px-5 py-3.5">
                <AccionesFilaCertificado identificador={cert.identificador} codigo={cert.codigo} anulado={cert.estado === 'anulado'} soloLectura />
              </td>
            </tr>
          ))}
        </Tabla>
      )}
    </BloqueFicha>
  );
}
