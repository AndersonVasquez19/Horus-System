import { AccionesEstudiante } from '@/components/academico/acciones-estudiante';
import { HistorialAcademico } from '@/components/academico/historial-academico';
import { BotonMatricularEstudiante } from '@/components/academico/modal-matricula';
import { BloqueFicha } from '@/components/shared/ficha/bloque';
import { BotonCopiarDato } from '@/components/shared/ui/acciones-celda';
import { Alerta } from '@/components/shared/ui/alerta';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Pestanas, type ElementoPestana } from '@/components/shared/ui/pestanas';
import type { CertificadoResumen, EstudianteDetalle } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { etiqueta } from '@/lib/panel/formato';
import { CertificadosEstudiante } from './certificados';
import { MatriculasEstudiante } from './matriculas';
import { ResumenEstudiante } from './resumen';

const CERTIFICADOS_EN_FICHA = 20;

type Certificados = { data: CertificadoResumen[]; meta: { total: number } };

/** Todo lo de un estudiante, ordenado: cabecera, acciones y una pestaña por tema. Se pinta dentro del modal. */
export async function ContenidoFichaEstudiante({ id, volverA }: { id: string; /** Dirección a la que volver si la sesión caducó. */ volverA: string }) {
  if (!/^\d{1,10}$/.test(id)) return <EstadoSinResultados titulo="El estudiante no existe" />;

  const rutaCertificados = `academico/certificados?estudiante_id=${id}`;
  const [resultado, resultadoCertificados, resultadoVigentes] = await Promise.all([
    consultarPanel<{ data: EstudianteDetalle }>(`academico/estudiantes/${id}`, volverA),
    consultarPanel<Certificados>(`${rutaCertificados}&per_page=${CERTIFICADOS_EN_FICHA}`, volverA),
    // Solo interesa el total: los vigentes pueden no estar todos entre los más recientes.
    consultarPanel<Certificados>(`${rutaCertificados}&estado=emitido&per_page=20`, volverA),
  ]);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin/academico" />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="El estudiante no existe" />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const estudiante = resultado.datos.data;
  const activo = !estudiante.eliminado && estudiante.estado === 'activo';
  const certificadosVigentes = resultadoVigentes.estado === 'ok' ? resultadoVigentes.datos.meta.total : null;

  const pestanas: ElementoPestana[] = [
    { id: 'resumen', etiqueta: 'Resumen', contenido: <ResumenEstudiante estudiante={estudiante} certificadosVigentes={certificadosVigentes} /> },
  ];
  // Sin `matriculas.ver` Laravel no envía las matrículas.
  if (estudiante.matriculas) {
    pestanas.push({
      id: 'matriculas',
      etiqueta: 'Matrículas',
      insignia: estudiante.matriculas.length,
      contenido: <MatriculasEstudiante estudiante={estudiante} matriculas={estudiante.matriculas} />,
    });
  }
  // Sin `certificados.ver` la pestaña no aparece; si la consulta falla, se dice en lugar de ocultarla.
  if (resultadoCertificados.estado !== 'prohibido') {
    pestanas.push({
      id: 'certificados',
      etiqueta: 'Certificados',
      ...(resultadoCertificados.estado === 'ok' ? { insignia: resultadoCertificados.datos.meta.total } : {}),
      contenido:
        resultadoCertificados.estado === 'ok' ? (
          <CertificadosEstudiante estudianteId={estudiante.id} certificados={resultadoCertificados.datos.data} total={resultadoCertificados.datos.meta.total} />
        ) : (
          <EstadoError texto="No se pudieron cargar los certificados del estudiante." />
        ),
    });
  }
  pestanas.push({
    id: 'historial',
    etiqueta: 'Historial',
    insignia: estudiante.historial.length,
    contenido: (
      <BloqueFicha id="estudiante-historial" titulo="Historial" descripcion="Operaciones registradas en la auditoría.">
        <HistorialAcademico entidad="estudiante" eventos={estudiante.historial} />
      </BloqueFicha>
    ),
  });

  const cabecera = (
    <div className="space-y-3 pb-1">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="break-words font-heading text-xl font-semibold text-panel-text">{estudiante.nombres} {estudiante.apellidos}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-panel-muted">
            <span className="inline-flex items-center gap-1">
              <span className="font-mono text-xs">DNI {estudiante.dni}</span>
              <BotonCopiarDato valor={estudiante.dni} etiqueta={`Copiar DNI ${estudiante.dni}`} />
            </span>
            <Insignia color={colorEstado(estudiante.estado)}>{etiqueta('estadoEstudiante', estudiante.estado)}</Insignia>
            {estudiante.eliminado ? <Insignia color="rojo">Eliminado</Insignia> : null}
          </div>
        </div>
        <AccionesEstudiante estudiante={estudiante}>
          {activo ? <BotonMatricularEstudiante estudianteId={estudiante.id} /> : null}
        </AccionesEstudiante>
      </div>

      {estudiante.eliminado ? (
        <Alerta tipo="aviso">Este estudiante está eliminado: no aparece en los listados ni puede matricularse.</Alerta>
      ) : !activo ? (
        <p className="text-sm text-panel-muted">Estudiante inactivo: para matricularlo, cámbialo a «Activo» en «Editar».</p>
      ) : null}
    </div>
  );

  return (
    <div>
      <Pestanas cabeceraFija={cabecera} etiquetaAria={`Secciones del estudiante ${estudiante.dni}`} elementos={pestanas} />
    </div>
  );
}
