import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/panel/estados-vista';
import { EtiquetaEstado, EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { BotonCopiarDato } from '@/components/panel/celdas-contacto';
import { Alerta } from '@/components/shared/ui/alerta';
import { Pestanas, type ElementoPestana } from '@/components/panel/pestanas';
import { BotonEditarEstudiante } from '@/features/academico/estudiantes/acciones';
import { HistorialEntidad } from '@/features/academico/comun/historial';
import type { CertificadoResumen, EstudianteDetalle } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { CertificadosEstudiante } from './certificados';
import { MatriculasEstudiante } from './matriculas';
import { ResumenEstudiante } from './resumen';

const CERTIFICADOS_EN_FICHA = 20;
const CERTIFICADOS_CONSULTA = 100;

type Certificados = { data: CertificadoResumen[]; meta: { total: number } };

/** Todo lo de un estudiante, ordenado: cabecera, acciones y una pestaña por tema. Se pinta dentro del modal. */
export async function ContenidoFichaEstudiante({ id, volverA }: { id: string; /** Dirección a la que volver si la sesión caducó. */ volverA: string }) {
  if (!/^\d{1,10}$/.test(id)) return <EstadoSinResultados titulo="El estudiante no existe" />;

  const rutaCertificados = `academico/certificados?estudiante_id=${id}`;
  const [resultado, resultadoCertificados] = await Promise.all([
    consultarPanel<{ data: EstudianteDetalle }>(`academico/estudiantes/${id}`, volverA),
    consultarPanel<Certificados>(`${rutaCertificados}&per_page=${CERTIFICADOS_CONSULTA}`, volverA),
  ]);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="El estudiante no existe" texto="Puede que se haya escrito mal la dirección." />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const estudiante = resultado.datos.data;
  const activo = !estudiante.eliminado && estudiante.estado === 'activo';
  const certificadosVigentesPorMatricula =
    resultadoCertificados.estado === 'ok'
      ? Object.fromEntries(
          resultadoCertificados.datos.data
            .filter((cert) => cert.estado === 'emitido')
            .map((cert) => [cert.matricula_id, { codigo: cert.codigo }]),
        )
      : {};

  const pestanas: ElementoPestana[] = [
    { id: 'resumen', etiqueta: 'Resumen', contenido: <ResumenEstudiante estudiante={estudiante} /> },
  ];
  // Sin `matriculas.ver` Laravel no envía las matrículas.
  if (estudiante.matriculas) {
    pestanas.push({
      id: 'matriculas',
      etiqueta: 'Matrículas',
      insignia: estudiante.matriculas.length,
      contenido: <MatriculasEstudiante estudiante={estudiante} matriculas={estudiante.matriculas} certificadosPorMatricula={certificadosVigentesPorMatricula} />,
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
          <CertificadosEstudiante
            estudianteId={estudiante.id}
            certificados={resultadoCertificados.datos.data.slice(0, CERTIFICADOS_EN_FICHA)}
            total={resultadoCertificados.datos.meta.total}
          />
        ) : (
          <EstadoError integrado texto="No se pudieron cargar los certificados del estudiante." />
        ),
    });
  }
  pestanas.push({
    id: 'historial',
    etiqueta: 'Historial',
    insignia: estudiante.historial.length,
    contenido: (
      <Seccion id="estudiante-historial" titulo="Historial" descripcion="Operaciones registradas en la auditoría.">
        <HistorialEntidad entidad="estudiante" eventos={estudiante.historial} />
      </Seccion>
    ),
  });

  const cabecera = (
    <div className="space-y-3 pb-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-xl font-semibold tracking-tight wrap-break-word text-foreground">{estudiante.nombres} {estudiante.apellidos}</p>
          <BotonEditarEstudiante estudiante={estudiante} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="font-panel-mono text-xs tabular">DNI {estudiante.dni}</span>
            <BotonCopiarDato valor={estudiante.dni} etiqueta={`Copiar DNI ${estudiante.dni}`} />
          </span>
          <EtiquetaEstado dominio="estudiante" valor={estudiante.estado} />
          {estudiante.eliminado ? <EtiquetaTono tono="peligro" texto="Eliminado" /> : null}
        </div>
      </div>

      {estudiante.eliminado ? (
        <Alerta tipo="aviso">Este estudiante está eliminado: no aparece en los listados ni puede matricularse.</Alerta>
      ) : !activo ? (
        <p className="text-sm text-muted-foreground">Estudiante inactivo: para matricularlo, cámbialo a «Activo» desde el listado de Estudiantes.</p>
      ) : null}
    </div>
  );

  return (
    <div>
      <Pestanas cabeceraFija={cabecera} etiquetaAria={`Secciones del estudiante ${estudiante.dni}`} elementos={pestanas} />
    </div>
  );
}
