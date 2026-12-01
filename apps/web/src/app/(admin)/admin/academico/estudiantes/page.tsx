import Link from 'next/link';
import { Suspense } from 'react';
import { BotonNuevoEstudiante } from '@/components/academico/acciones-estudiante';
import { ContenidoFichaEstudiante } from '@/components/academico/ficha-estudiante/contenido';
import { BotonImportarEstudiantes } from '@/components/academico/importar-estudiantes';
import { BotonCopiarDato, CeldaCorreo, CeldaTelefono, EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { IconoVer } from '@/components/shared/ficha/icono-ver';
import { EsqueletoFichaModal, ModalFicha } from '@/components/shared/ficha/modal';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { Casilla } from '@/components/shared/ui/casilla';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/shared/ui/estados';
import { CampoBusqueda, FiltrosListado, SelectorFiltro, SelectorPorPagina, parametro } from '@/components/shared/ui/filtros-listado';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Paginacion, type MetaListado } from '@/components/shared/ui/paginacion';
import { EsqueletoListado, Tabla } from '@/components/shared/ui/tabla';
import type { EstudianteResumen } from '@/features/academico/tipos';
import { consulta, consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeEstudiante } from '@/lib/panel/contacto';
import { rutaFichaEstudiante } from '@/lib/panel/ficha-estudiante';
import { ETIQUETAS, etiqueta, fecha } from '@/lib/panel/formato';

export const metadata = { title: 'Estudiantes · Gestión académica' };

const RUTA = '/admin/academico/estudiantes';
const PARAMETROS = ['busqueda', 'estado', 'eliminados', 'sort', 'per_page', 'page'] as const;

type Parametros = Record<string, string | string[] | undefined>;

export default function EstudiantesPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  return (
    <>
      <EncabezadoPagina
        titulo="Estudiantes"
        descripcion="Registro de estudiantes, sus datos de contacto y su estado."
        migas={[{ etiqueta: 'Inicio', href: '/admin/academico' }, { etiqueta: 'Estudiantes' }]}
        acciones={
          <div className="flex flex-wrap gap-2">
            <BotonImportarEstudiantes />
            <BotonNuevoEstudiante />
          </div>
        }
      />
      <Suspense fallback={<EsqueletoListado etiqueta="Cargando estudiantes" />}>
        <ListadoEstudiantes searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <FichaDeLaDireccion searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** El modal de la ficha, abierto por `?ver=<id>`. Va aparte del listado: abrirlo no cambia lo que se ve detrás. */
async function FichaDeLaDireccion({ searchParams }: { searchParams: Promise<Parametros> }) {
  const parametros = await searchParams;
  const ver = parametro(parametros, 'ver').slice(0, 20);
  const volverA = ver === '' ? RUTA : rutaFichaEstudiante(ver, consulta(parametros, PARAMETROS));

  return (
    <ModalFicha ver={ver === '' ? null : ver} titulo="Ficha del estudiante" listado={RUTA}>
      {ver === '' ? null : (
        <Suspense key={ver} fallback={<EsqueletoFichaModal etiqueta="Cargando el estudiante" />}>
          <ContenidoFichaEstudiante id={ver} volverA={volverA} />
        </Suspense>
      )}
    </ModalFicha>
  );
}

async function ListadoEstudiantes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const parametros = await searchParams;
  const cadena = consulta(parametros, PARAMETROS);
  const resultado = await consultarPanel<{ data: EstudianteResumen[]; meta: MetaListado }>(`academico/estudiantes${cadena}`, `${RUTA}${cadena}`);

  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin/academico" />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { data: estudiantes, meta } = resultado.datos;
  const actuales = Object.fromEntries(
    PARAMETROS.filter((nombre) => nombre !== 'page' && parametro(parametros, nombre) !== '').map((nombre) => [nombre, parametro(parametros, nombre)]),
  );
  const hayFiltros = Object.keys(meta.filtros).length > 0;

  return (
    <div className="space-y-4">
      <FiltrosListado tono="academico" ruta={RUTA} hayFiltros={hayFiltros}>
        <CampoBusqueda tono="academico" nombre="busqueda" valor={parametro(parametros, 'busqueda')} marcador="DNI, nombres o apellidos" />
        <SelectorFiltro tono="academico" nombre="estado" etiqueta="Estado" valor={parametro(parametros, 'estado')} opciones={ETIQUETAS.estadoEstudiante} />
        <SelectorFiltro
          tono="academico"
          nombre="sort"
          etiqueta="Ordenar por"
          valor={parametro(parametros, 'sort') || 'apellidos'}
          todos={null}
          opciones={{ apellidos: 'Apellidos (A–Z)', '-apellidos': 'Apellidos (Z–A)', dni: 'DNI', '-creado': 'Más recientes' }}
        />
        <SelectorPorPagina tono="academico" valor={parametro(parametros, 'per_page')} />
        <Casilla compacta name="eliminados" value="1" defaultChecked={parametro(parametros, 'eliminados') === '1'} etiqueta="Eliminados" className="pb-0.5" />
      </FiltrosListado>

      <div className="flex justify-end">
        <BotonExportarListado
          ruta="academico/estudiantes/exportar"
          rutaPdf="academico/estudiantes/pdf"
          filtros={consulta(parametros, ['busqueda', 'estado', 'eliminados', 'sort'])}
          permiso="estudiantes.ver"
        />
      </div>

      {estudiantes.length === 0 ? (
        hayFiltros ? (
          <EstadoSinResultados titulo="Ningún estudiante coincide con los filtros" texto="Prueba con otros criterios o limpia los filtros." />
        ) : (
          <EstadoVacio titulo="Todavía no hay estudiantes registrados" texto="Registra el primero con «Nuevo estudiante»." />
        )
      ) : (
        <Tabla accionesFijas
          titulo={`Estudiantes (${meta.total})`}
          columnas={[
            { texto: 'Estudiante', orden: 'apellidos' },
            { texto: 'DNI', orden: 'dni' },
            { texto: 'Contacto' },
            { texto: 'Registrado', orden: 'creado' },
            'Estado',
            { texto: 'Acciones', oculta: true, derecha: true },
          ]}
          ordenActual={meta.orden}
          rutaOrden={RUTA}
          parametrosOrden={actuales}
          pie={<Paginacion meta={meta} ruta={RUTA} parametros={actuales} />}
        >
          {estudiantes.map((estudiante) => {
            const nombreCompleto = `${estudiante.nombres} ${estudiante.apellidos}`.trim();
            return (
              <tr key={estudiante.id} className="hover:bg-academico-50/50">
                <td className="px-4 py-3">
                  <Link href={rutaFichaEstudiante(estudiante.id, cadena)} scroll={false} className="font-semibold text-panel-text hover:text-academico-800 hover:underline">
                    {estudiante.apellidos}, {estudiante.nombres}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-mono text-xs text-panel-muted">{estudiante.dni}</span>
                    <BotonCopiarDato valor={estudiante.dni} etiqueta={`Copiar DNI ${estudiante.dni}`} />
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <CeldaCorreo email={estudiante.email} conMailto />
                    <CeldaTelefono telefono={estudiante.telefono} mensajeWa={mensajeEstudiante({ nombre: nombreCompleto })} />
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(estudiante.creado_en)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    <Insignia color={colorEstado(estudiante.estado)}>{etiqueta('estadoEstudiante', estudiante.estado)}</Insignia>
                    {estudiante.eliminado ? <Insignia color="rojo">Eliminado</Insignia> : null}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <EnlaceAccionFila href={rutaFichaEstudiante(estudiante.id, cadena)} etiqueta="Ver" nombre={`Ver al estudiante ${estudiante.dni}`} icono={<IconoVer />} sinDesplazar />
                </td>
              </tr>
            );
          })}
        </Tabla>
      )}
    </div>
  );
}
