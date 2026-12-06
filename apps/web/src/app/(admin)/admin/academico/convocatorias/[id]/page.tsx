import Link from 'next/link';
import { Suspense } from 'react';
import { MenuFilaCertificado } from '@/features/academico/certificados/acciones';
import { BotonEmitirLoteCertificados } from '@/features/academico/certificados/emision';
import { PanelListaEspera } from '@/features/academico/convocatorias/lista-espera';
import { BotonMatriculaMasiva } from '@/features/academico/convocatorias/matricula-masiva';
import { BotonMatricularEnEdicion } from '@/features/academico/matriculas/modal';
import { BarraProgreso } from '@/components/panel/barra-progreso';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoNoEncontrado, EstadoProhibido } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { ListaDatos, Seccion } from '@/components/panel/seccion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { BotonesContacto } from '@/components/panel/botones-contacto';
import { Alerta } from '@/components/shared/ui/alerta';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { Pestanas, type ElementoPestana } from '@/components/panel/pestanas';
import { Skeleton } from '@/components/ui/skeleton';
import { AccionesConvocatoria } from '@/features/academico/convocatorias/acciones-convocatoria';
import { EditorHorarios } from '@/features/academico/convocatorias/editor-horarios';
import { TRANSICIONES_CONVOCATORIA, type CertificadoResumen, type ConvocatoriaDetalle, type ListaEsperaVista, type MatriculadoEdicion } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeBienvenida } from '@/lib/panel/contacto';
import { esPositivo, etiqueta, fecha, moneda } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { obtenerSesion } from '@/lib/panel/sesion';

export const metadata = { title: 'Convocatoria · Gestión académica' };

// Ver la nota de academico/cursos/[id]: rutas dinámicas sin prerender.
export const instant = false;

const LISTADO = rutas.convocatorias.listado();

export default function ConvocatoriaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EsqueletoFicha />}>
      <Ficha params={params} />
    </Suspense>
  );
}

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoNoEncontrado volver={LISTADO} />;

  const [resultado, sesionRes] = await Promise.all([consultarPanel<{ data: ConvocatoriaDetalle }>(`academico/convocatorias/${id}`, rutas.convocatorias.detalle(id)), obtenerSesion()]);
  if (resultado.estado === 'prohibido') return <EstadoProhibido />;
  if (resultado.estado === 'no_encontrado') return <EstadoNoEncontrado volver={LISTADO} />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const c = resultado.datos.data;
  const transiciones = TRANSICIONES_CONVOCATORIA[c.estado];
  const admiteMatriculas = (c.estado === 'abierta' || c.estado === 'en_curso') && c.cupos.disponibles > 0;
  const puedeVerCertificados = sesionRes.estado === 'autenticado' && sesionRes.sesion.permisos.includes('certificados.ver');

  const pestanas: ElementoPestana[] = [
    {
      id: 'resumen',
      etiqueta: 'Resumen y horario',
      contenido: (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-5">
          <Seccion id="titulo-datos" titulo="Datos" className="min-w-0 xl:col-span-2">
            <ListaDatos
              filas={[
                ['Código', <span key="codigo" className="font-panel-mono">{c.codigo}</span>],
                [
                  'Curso',
                  c.curso ? (
                    <Link key="curso" href={rutas.cursos.detalle(c.curso.id)} className="hover:text-primary">
                      {c.curso.nombre}
                    </Link>
                  ) : (
                    '—'
                  ),
                ],
                ['Modalidad', etiqueta('modalidad', c.modalidad)],
                ['Periodo', <span key="periodo" className="tabular">{`${fecha(c.fecha_inicio)} – ${fecha(c.fecha_fin)}`}</span>],
                ['Cupos', <Cupos key="cupos" convocatoria={c} />],
                ['Registrada', fecha(c.creado_en)],
              ]}
            />
          </Seccion>
          <Seccion id="titulo-horario" titulo="Horario" descripcion="Dos bloques del mismo día no pueden solaparse." className="min-w-0 xl:col-span-3">
            <EditorHorarios convocatoria={c} editable={transiciones.length > 0} />
          </Seccion>
        </div>
      ),
    },
  ];

  if (c.matriculados !== undefined) {
    pestanas.push({
      id: 'matriculados',
      etiqueta: 'Matriculados',
      insignia: c.matriculados.length,
      contenido: <Matriculados convocatoria={c} matriculados={c.matriculados} />,
    });
  }
  pestanas.push({
    id: 'espera',
    etiqueta: 'Lista de espera',
    contenido: (
      <Suspense fallback={<Skeleton className="h-40 rounded-card" aria-label="Cargando la lista de espera" />}>
        <ListaEspera identificador={id} />
      </Suspense>
    ),
  });
  if (puedeVerCertificados) {
    pestanas.push({
      id: 'certificados',
      etiqueta: 'Certificados',
      contenido: (
        <Suspense fallback={<Skeleton className="h-40 rounded-card" aria-label="Cargando certificados" />}>
          <Certificados convocatoria={c} />
        </Suspense>
      ),
    });
  }

  return (
    <div className="space-y-6">
      <CabeceraPagina
        titulo={c.nombre ?? c.codigo}
        descripcion={c.curso ? `${c.codigo} · ${c.curso.nombre}` : c.codigo}
        migas={[{ etiqueta: 'Convocatorias', href: LISTADO }, { etiqueta: c.codigo }]}
        meta={<EtiquetaEstado dominio="convocatoria" valor={c.estado} />}
        acciones={
          <>
            <BotonMatricularEnEdicion cursoId={c.curso?.id ?? null} convocatoria={c.identificador} disponible={admiteMatriculas} />
            <BotonMatriculaMasiva convocatoria={c.identificador} disponible={admiteMatriculas} />
            <AccionesConvocatoria convocatoria={c} transiciones={transiciones} />
          </>
        }
      />

      <MotivoSinMatriculas convocatoria={c} />
      {c.avisos && c.avisos.length > 0 ? <Alerta tipo="aviso">{c.avisos.join(' ')}</Alerta> : null}

      <Pestanas etiquetaAria={`Secciones de la convocatoria ${c.codigo}`} elementos={pestanas} />
    </div>
  );
}

/**
 * Por qué «Matricular» no aparece: así nadie se queda buscando el botón. Solo admiten matrículas las convocatorias
 * abiertas o en curso con cupo libre (`Convocatoria::MATRICULABLES` en Laravel).
 */
function MotivoSinMatriculas({ convocatoria: c }: { convocatoria: ConvocatoriaDetalle }) {
  if (c.estado === 'borrador') {
    return (
      <Alerta tipo="info" titulo="Convocatoria en borrador">
        Nadie puede matricularse todavía. Revisa fechas, cupos y horario y pulsa «Abrir inscripciones» cuando esté lista.
      </Alerta>
    );
  }
  if ((c.estado === 'abierta' || c.estado === 'en_curso') && c.cupos.disponibles <= 0) {
    return (
      <Alerta tipo="aviso" titulo="Convocatoria llena">
        No quedan cupos libres. Anota a los interesados en la lista de espera o abre la siguiente convocatoria desde «Más acciones».
      </Alerta>
    );
  }
  if (c.estado === 'cerrada' || c.estado === 'cancelada') {
    return <Alerta tipo="info">Esta convocatoria está {c.estado === 'cerrada' ? 'cerrada' : 'cancelada'} y ya no admite matrículas.</Alerta>;
  }
  return null;
}

function Cupos({ convocatoria: c }: { convocatoria: ConvocatoriaDetalle }) {
  return (
    <div className="space-y-1.5">
      <p className="tabular">
        {c.cupos.ocupados} ocupados de {c.cupos.maximos} · <span className="font-normal text-muted-foreground">{c.cupos.disponibles} libres</span>
      </p>
      <BarraProgreso valor={c.cupos.ocupados} total={c.cupos.maximos} etiqueta="Cupos ocupados" tono={c.cupos.disponibles <= 0 ? 'peligro' : 'primario'} className="max-w-48" />
    </div>
  );
}

function Matriculados({ convocatoria: c, matriculados }: { convocatoria: ConvocatoriaDetalle; matriculados: MatriculadoEdicion[] }) {
  const curso = c.curso?.nombre ?? c.nombre ?? c.codigo;
  const columnas: ColumnaTabla<MatriculadoEdicion>[] = [
    {
      id: 'estudiante',
      cabecera: 'Estudiante',
      principal: true,
      celda: (m) => (
        <div className="min-w-0">
          <Link href={rutas.matriculas.detalle(m.id)} className="font-medium text-foreground hover:text-primary">
            {m.estudiante?.nombre ?? 'Sin estudiante'}
          </Link>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span className="font-panel-mono tabular">{`#${m.id}${m.estudiante ? ` · ${m.estudiante.dni}` : ''}`}</span>
          </p>
        </div>
      ),
    },
    { id: 'estado', cabecera: 'Matrícula', celda: (m) => <EtiquetaEstado dominio="matricula" valor={m.estado} /> },
    {
      id: 'cobro',
      cabecera: 'Cobro',
      celda: (m) =>
        m.obligacion ? (
          <div className="flex flex-col items-start gap-0.5">
            <EtiquetaEstado dominio="cobro" valor={m.obligacion.estado} />
            {esPositivo(m.obligacion.saldo) ? <span className="text-xs text-muted-foreground tabular">Debe {moneda(m.obligacion.saldo)}</span> : null}
          </div>
        ) : (
          <EtiquetaEstado dominio="cobro" valor="sin_obligacion" />
        ),
    },
    { id: 'fecha', cabecera: 'Fecha', ocultarEnMovil: true, celda: (m) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(m.fecha)}</span> },
    {
      id: 'contacto',
      cabecera: 'Contacto',
      alinear: 'derecha',
      celda: (m) => {
        if (!m.estudiante) return '—';
        const mensaje = mensajeBienvenida({ nombre: m.estudiante.nombre, curso, edicion: c.codigo });
        return (
          <BotonesContacto compacto telefono={m.estudiante.telefono} email={m.estudiante.email} mensajeWa={mensaje} asuntoCorreo={`Convocatoria ${c.codigo}`} cuerpoCorreo={mensaje} />
        );
      },
    },
  ];

  return (
    <Seccion
      id="titulo-matriculados"
      titulo="Matriculados"
      descripcion="Estudiantes inscritos, su cobro y contacto rápido."
      sinRelleno={matriculados.length > 0}
      acciones={
        <BotonExportarListado
          ruta={`academico/convocatorias/${c.identificador}/matriculados/excel`}
          rutaPdf={`academico/convocatorias/${c.identificador}/lista-aula/pdf`}
          permiso="matriculas.exportar-listas"
          etiquetaPdf="Lista PDF"
        />
      }
    >
      {matriculados.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Todavía no hay estudiantes matriculados en esta convocatoria.</p>
      ) : (
        <TablaDatos plana titulo={`Matriculados en ${c.codigo}`} columnas={columnas} filas={matriculados} clave={(m) => m.id} anchoMinimo="48rem" />
      )}
    </Seccion>
  );
}

/** Lista de espera (`convocatorias.ver`; agregar y quitar, con `matriculas.crear`). */
async function ListaEspera({ identificador }: { identificador: string }) {
  const resultado = await consultarPanel<{ data: ListaEsperaVista }>(`academico/convocatorias/${identificador}/lista-espera`, rutas.convocatorias.detalle(identificador));
  return (
    <Seccion id="titulo-espera" titulo="Lista de espera" descripcion="Personas que esperan un cupo, en orden de llegada. Solo se anota a alguien cuando la convocatoria está llena.">
      {resultado.estado === 'ok' ? <PanelListaEspera convocatoria={identificador} datos={resultado.datos.data} /> : <EstadoError titulo="No se pudo cargar la lista de espera" integrado />}
    </Seccion>
  );
}

const COLUMNAS_CERTIFICADOS: readonly ColumnaTabla<CertificadoResumen>[] = [
  {
    id: 'estudiante',
    cabecera: 'Estudiante',
    principal: true,
    celda: (cert) => (
      <div className="min-w-0">
        <p className="font-medium text-foreground">{cert.estudiante.nombre}</p>
        <p className="mt-0.5 font-panel-mono text-xs text-muted-foreground">DNI {cert.estudiante.dni}</p>
      </div>
    ),
  },
  { id: 'codigo', cabecera: 'Código', celda: (cert) => <span className="font-panel-mono text-sm whitespace-nowrap">{cert.codigo}</span> },
  { id: 'estado', cabecera: 'Estado', celda: (cert) => <EtiquetaEstado dominio="certificado" valor={cert.estado} /> },
  { id: 'emitido', cabecera: 'Emitido', ocultarEnMovil: true, celda: (cert) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(cert.emitido_en)}</span> },
];

/** Certificados de la convocatoria y emisión en lote (solo con `certificados.ver`). */
async function Certificados({ convocatoria: c }: { convocatoria: ConvocatoriaDetalle }) {
  const resultado = await consultarPanel<{ data: CertificadoResumen[]; meta: { total: number } }>(
    `academico/certificados?convocatoria=${encodeURIComponent(c.identificador)}&per_page=100`,
    rutas.convocatorias.detalle(c.identificador),
  );
  if (resultado.estado === 'prohibido') return null;
  if (resultado.estado !== 'ok') return <EstadoError titulo="No se pudieron cargar los certificados de esta convocatoria" />;

  const { data: lista, meta } = resultado.datos;
  return (
    <Seccion
      id="titulo-certificados"
      titulo={`Certificados (${meta.total})`}
      descripcion="Emite diplomas en lote para los matriculados sin deuda pendiente, o descarga cada PDF."
      sinRelleno={lista.length > 0}
      acciones={<BotonEmitirLoteCertificados convocatoriaId={c.identificador} codigoEdicion={c.codigo} />}
    >
      {lista.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Todavía no se han emitido certificados para esta convocatoria.</p>
      ) : (
        <TablaDatos
          plana
          titulo={`Certificados de ${c.codigo}`}
          columnas={COLUMNAS_CERTIFICADOS}
          filas={lista}
          clave={(cert) => cert.identificador}
          acciones={(cert) => <MenuFilaCertificado certificado={{ identificador: cert.identificador, codigo: cert.codigo, estado: cert.estado }} />}
          pie={
            meta.total > lista.length ? (
              <p className="text-xs text-muted-foreground">
                Se muestran {lista.length} de {meta.total}.{' '}
                <Link href={rutas.certificados.listado({ convocatoria: c.identificador })} className="font-medium text-primary hover:underline">
                  Ver todos
                </Link>
              </p>
            ) : undefined
          }
        />
      )}
    </Seccion>
  );
}

function EsqueletoFicha() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando la convocatoria">
      <Skeleton className="h-16 w-80" />
      <Skeleton className="h-9 w-96" />
      <div className="grid gap-6 xl:grid-cols-5">
        <Skeleton className="h-72 rounded-card xl:col-span-2" />
        <Skeleton className="h-72 rounded-card xl:col-span-3" />
      </div>
    </div>
  );
}
