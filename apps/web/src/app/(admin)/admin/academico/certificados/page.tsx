import Link from 'next/link';
import { Award } from 'lucide-react';
import { Suspense } from 'react';
import { AccionesFilaCertificado } from '@/components/academico/acciones-certificado';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/shared/ui/estados';
import { CampoBusqueda, CampoFecha, FiltrosListado, SelectorFiltro, SelectorPorPagina, parametro } from '@/components/shared/ui/filtros-listado';
import { Insignia } from '@/components/shared/ui/insignia';
import { Paginacion, type MetaListado } from '@/components/shared/ui/paginacion';
import { EsqueletoListado, Tabla } from '@/components/shared/ui/tabla';
import type { CertificadoResumen } from '@/features/academico/tipos';
import { consulta, consultarPanel } from '@/lib/panel/api-servidor';
import { fecha } from '@/lib/panel/formato';

export const metadata = { title: 'Certificados · Gestión académica' };

const RUTA = '/admin/academico/certificados';
const PARAMETROS = ['buscar', 'estado', 'convocatoria', 'curso_id', 'estudiante_id', 'desde', 'hasta', 'sort', 'per_page', 'page'] as const;
const FILTROS_EXPORTACION = ['buscar', 'estado', 'convocatoria', 'curso_id', 'estudiante_id', 'desde', 'hasta', 'sort'] as const;

type Parametros = Record<string, string | string[] | undefined>;

export default function CertificadosPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  return (
    <>
      <EncabezadoPagina
        titulo="Certificados"
        descripcion="Diplomas institucionales emitidos con código verificable. Para emitir por lote, ingresa a la convocatoria correspondiente."
        migas={[{ etiqueta: 'Inicio', href: '/admin/academico' }, { etiqueta: 'Certificados' }]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/academico/convocatorias"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-panel-border bg-panel-surface px-4 text-sm font-medium text-panel-ink transition hover:bg-panel-bg"
            >
              <Award className="h-4 w-4 text-academico-700" aria-hidden="true" />
              Ir a convocatorias
            </Link>
          </div>
        }
      />
      <Suspense fallback={<EsqueletoListado etiqueta="Cargando certificados" />}>
        <ListadoCertificados searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ListadoCertificados({ searchParams }: { searchParams: Promise<Parametros> }) {
  const parametros = await searchParams;
  const cadena = consulta(parametros, PARAMETROS);
  const resultado = await consultarPanel<{ data: CertificadoResumen[]; meta: MetaListado & { cursos?: { id: number; codigo: string; nombre: string }[] } }>(
    `academico/certificados${cadena}`,
    `${RUTA}${cadena}`,
  );

  if (resultado.estado === 'prohibido') {
    return <EstadoProhibido volver="/admin/academico" />;
  }
  if (resultado.estado !== 'ok') {
    return <EstadoError texto="No se pudo cargar el registro de certificados. Inténtalo de nuevo en unos minutos." />;
  }

  const { data: certificados, meta } = resultado.datos;
  const actuales = Object.fromEntries(
    PARAMETROS.filter((nombre) => nombre !== 'page' && parametro(parametros, nombre) !== '').map((nombre) => [nombre, parametro(parametros, nombre)]),
  );
  const hayFiltros = Object.keys(meta.filtros).length > 0;

  const filtroConvocatoria = parametro(parametros, 'convocatoria');
  const filtroEstudiante = parametro(parametros, 'estudiante_id');

  return (
    <div className="space-y-4">
      <FiltrosListado
        tono="academico"
        ruta={RUTA}
        hayFiltros={hayFiltros}
        ocultos={{
          convocatoria: filtroConvocatoria,
          estudiante_id: filtroEstudiante,
        }}
      >
        <CampoBusqueda
          tono="academico"
          nombre="buscar"
          valor={parametro(parametros, 'buscar')}
          marcador="Código (HORUS-…), DNI, estudiante o curso"
          etiqueta="Buscar certificado"
        />
        <SelectorFiltro
          tono="academico"
          nombre="estado"
          etiqueta="Estado"
          valor={parametro(parametros, 'estado')}
          opciones={{ emitido: 'Emitidos', anulado: 'Anulados' }}
        />
        {meta.cursos && meta.cursos.length > 0 ? (
          <SelectorFiltro
            tono="academico"
            nombre="curso_id"
            etiqueta="Curso"
            valor={parametro(parametros, 'curso_id')}
            opciones={Object.fromEntries(meta.cursos.map((c) => [String(c.id), `${c.codigo} · ${c.nombre}`]))}
          />
        ) : null}
        <SelectorFiltro
          tono="academico"
          nombre="sort"
          etiqueta="Ordenar"
          valor={parametro(parametros, 'sort')}
          todos="Más recientes"
          opciones={{ emitido_en: 'Más antiguos', codigo: 'Código (A–Z)', '-codigo': 'Código (Z–A)' }}
        />
        <CampoFecha tono="academico" nombre="desde" etiqueta="Emitido desde" valor={parametro(parametros, 'desde')} max={parametro(parametros, 'hasta') || undefined} />
        <CampoFecha tono="academico" nombre="hasta" etiqueta="Emitido hasta" valor={parametro(parametros, 'hasta')} min={parametro(parametros, 'desde') || undefined} />
        <SelectorPorPagina tono="academico" valor={parametro(parametros, 'per_page')} />
      </FiltrosListado>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-panel-muted">
          {filtroConvocatoria ? <Insignia color="azul">Filtrado por convocatoria</Insignia> : null}
          {filtroEstudiante ? <Insignia color="azul">Filtrado por estudiante #{filtroEstudiante}</Insignia> : null}
        </div>
        <BotonExportarListado
          ruta="academico/certificados/exportar"
          rutaPdf="academico/certificados/pdf"
          filtros={consulta(parametros, FILTROS_EXPORTACION)}
          permiso="certificados.ver"
        />
      </div>

      {certificados.length === 0 ? (
        hayFiltros ? (
          <EstadoSinResultados titulo="Ningún certificado coincide con los filtros" texto="Prueba con otro código, DNI o limpia los filtros." />
        ) : (
          <EstadoVacio
            titulo="Todavía no hay certificados emitidos"
            texto="Puedes emitir certificados en lote desde la pestaña Certificados dentro de cada convocatoria."
          />
        )
      ) : (
        <Tabla
          accionesFijas
          titulo={`Certificados (${meta.total})`}
          columnas={[
            'Código',
            'Estudiante',
            'Curso y convocatoria',
            'Envío y observaciones',
            'Estado',
            'Emitido',
            { texto: 'Acciones', derecha: true },
          ]}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={actuales} />}
        >
          {certificados.map((c) => (
            <tr key={c.identificador} className="hover:bg-academico-50/50">
              <td className="whitespace-nowrap px-4 py-3">
                <span className="font-mono text-sm font-semibold text-panel-ink">{c.codigo}</span>
              </td>
              <td className="px-4 py-3">
                {c.estudiante.id ? (
                  <Link href={`/admin/academico/estudiantes/${c.estudiante.id}`} className="font-semibold text-academico-700 hover:underline">
                    {c.estudiante.nombre}
                  </Link>
                ) : (
                  <span className="font-semibold text-panel-ink">{c.estudiante.nombre}</span>
                )}
                <div className="font-mono text-xs text-panel-muted">DNI {c.estudiante.dni || '—'}</div>
              </td>
              <td className="px-4 py-3">
                <div className="font-medium text-panel-ink">{c.curso.nombre}</div>
                <div className="text-xs text-panel-muted">
                  {c.edicion ? (
                    <Link href={`/admin/academico/convocatorias/${c.edicion.identificador}`} className="hover:underline">
                      Convocatoria {c.edicion.codigo}
                    </Link>
                  ) : (
                    <span>Matrícula #{c.matricula_id}</span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-panel-muted">
                {c.correo_enviado_en ? (
                  <div className="text-emerald-700">Correo enviado: {fecha(c.correo_enviado_en)}</div>
                ) : c.correo_error ? (
                  <div className="text-estado-error">Error de envío ({c.correo_error})</div>
                ) : (
                  <div>Sin envío de correo</div>
                )}
                {c.motivo_excepcion ? (
                  <div className="mt-0.5 max-w-[14rem] truncate text-amber-800" title={c.motivo_excepcion}>
                    Excepción: {c.motivo_excepcion}
                  </div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <Insignia color={c.estado === 'emitido' ? 'verde' : 'rojo'}>
                  {c.estado_etiqueta}
                </Insignia>
                {c.motivo_anulacion ? (
                  <div className="mt-1 max-w-[14rem] truncate text-xs text-panel-muted" title={c.motivo_anulacion}>
                    {c.motivo_anulacion}
                  </div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-panel-muted">
                <div>{fecha(c.emitido_en)}</div>
                {c.emitido_por ? <div>por {c.emitido_por}</div> : null}
              </td>
              <td className="px-4 py-3">
                <AccionesFilaCertificado
                  identificador={c.identificador}
                  codigo={c.codigo}
                  anulado={c.estado === 'anulado'}
                />
              </td>
            </tr>
          ))}
        </Tabla>
      )}
    </div>
  );
}
