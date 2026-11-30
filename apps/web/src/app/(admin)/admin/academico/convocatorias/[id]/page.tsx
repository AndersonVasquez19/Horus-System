import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Suspense } from 'react';
import { AccionesConvocatoria, EditorHorarios } from '@/components/academico/acciones-convocatoria';
import { PanelListaEspera } from '@/components/academico/lista-espera';
import { BotonMatriculaMasiva } from '@/components/academico/matricula-masiva';
import { BotonMatricularEnEdicion } from '@/components/academico/modal-matricula';
import { Alerta } from '@/components/shared/ui/alerta';
import { BotonExportarListado } from '@/components/shared/ui/boton-exportar-listado';
import { BotonesContacto, BotonesGrupoWhatsApp } from '@/components/shared/ui/acciones-contacto';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia, colorEstado, type ColorInsignia } from '@/components/shared/ui/insignia';
import { Pestanas, type ElementoPestana } from '@/components/shared/ui/pestanas';
import { EsqueletoFicha, ListaDatos, Seccion, Tabla } from '@/components/shared/ui/tabla';
import { AccionesFilaCertificado, BotonEmitirLoteCertificados } from '@/components/academico/acciones-certificado';
import { TRANSICIONES_CONVOCATORIA, type CertificadoResumen, type ConvocatoriaDetalle, type EstadoCobro, type ListaEsperaVista } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeBienvenida } from '@/lib/panel/contacto';
import { etiqueta, fecha, moneda, COBRO } from '@/lib/panel/formato';

export const metadata = { title: 'Edición · Gestión académica' };

// Ver la nota de academico/cursos/[id]: la Navbar pública del layout raíz bloquea el prerender de rutas dinámicas.
export const instant = false;

const LISTADO = '/admin/academico/convocatorias';
const ESTADOS_COBRO: Record<EstadoCobro, { texto: string; color: ColorInsignia }> = COBRO;

export default function ConvocatoriaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EsqueletoFicha etiqueta="Cargando la edición" />}>
      <Ficha params={params} />
    </Suspense>
  );
}

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const volver = (
    <Link href={LISTADO} className="inline-flex items-center gap-1 text-sm font-semibold text-academico-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver a ediciones
    </Link>
  );

  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoSinResultados titulo="La edición no existe" accion={volver} />;

  const resultado = await consultarPanel<{ data: ConvocatoriaDetalle }>(`academico/convocatorias/${id}`, `${LISTADO}/${id}`);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin/academico" />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="La edición no existe" accion={volver} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." accion={volver} />;

  const c = resultado.datos.data;
  const transiciones = TRANSICIONES_CONVOCATORIA[c.estado];

  return (
    <>
      <EncabezadoPagina
        titulo={c.nombre ?? c.codigo}
        descripcion={c.curso ? `${c.codigo} · ${c.curso.nombre}` : c.codigo}
        migas={[{ etiqueta: 'Inicio', href: '/admin/academico' }, { etiqueta: 'Ediciones', href: LISTADO }, { etiqueta: c.codigo }]}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <BotonMatricularEnEdicion cursoId={c.curso?.id ?? null} convocatoria={c.identificador} disponible={c.estado === 'abierta' || c.estado === 'en_curso'} />
            <BotonMatriculaMasiva convocatoria={c.identificador} disponible={c.estado === 'abierta' || c.estado === 'en_curso'} />
            <AccionesConvocatoria convocatoria={c} transiciones={transiciones} />
          </div>
        }
      />

      {c.avisos && c.avisos.length > 0 ? (
        <div className="mb-4">
          <Alerta tipo="aviso">{c.avisos.join(' ')}</Alerta>
        </div>
      ) : null}

      <Pestanas
        etiquetaAria={`Secciones de la edición ${c.codigo}`}
        elementos={[
          {
            id: 'resumen',
            etiqueta: 'Resumen y horario',
            contenido: (
              <div className="grid gap-6 xl:grid-cols-3">
                <Seccion id="titulo-datos" titulo="Datos" acciones={<Insignia color={colorEstado(c.estado)}>{etiqueta('estadoConvocatoria', c.estado)}</Insignia>}>
                  <ListaDatos
                    filas={[
                      ['Código', c.codigo],
                      [
                        'Curso',
                        c.curso ? <Link href={`/admin/academico/cursos/${c.curso.id}`} className="font-semibold text-academico-700 hover:underline">{c.curso.nombre}</Link> : '—',
                      ],
                      ['Modalidad', etiqueta('modalidad', c.modalidad)],
                      ['Inicio', fecha(c.fecha_inicio)],
                      ['Fin', fecha(c.fecha_fin)],
                      ['Cupos', `${c.cupos.disponibles} disponibles de ${c.cupos.maximos} (${c.cupos.ocupados} ocupados)`],
                      ['Registrada', fecha(c.creado_en)],
                    ]}
                  />
                  {c.curso?.enlace_grupo_whatsapp ? (
                    <div className="mt-4 border-t border-panel-border pt-3">
                      <p className="mb-2 text-xs font-medium text-panel-muted">Grupo de WhatsApp del curso</p>
                      <BotonesGrupoWhatsApp enlace={c.curso.enlace_grupo_whatsapp} />
                    </div>
                  ) : null}
                </Seccion>
                <div className="xl:col-span-2">
                  <Seccion id="titulo-horario" titulo="Horario" descripcion="Los bloques se guardan juntos; dos bloques del mismo día no pueden solaparse.">
                    <EditorHorarios convocatoria={c} editable={transiciones.length > 0} />
                  </Seccion>
                </div>
              </div>
            ),
          },
          ...(c.matriculados !== undefined
            ? [
                {
                  id: 'matriculados',
                  etiqueta: 'Matriculados',
                  insignia: c.matriculados.length,
                  contenido: (
                    <Seccion
                      id="titulo-matriculados"
                      titulo={`Matriculados (${c.matriculados.length})`}
                      descripcion="Estudiantes inscritos en esta edición, estado de cobro y contacto rápido."
                      acciones={
                        <div className="flex flex-wrap items-center gap-2">
                          <BotonExportarListado
                            ruta={`academico/convocatorias/${c.identificador}/matriculados/excel`}
                            rutaPdf={`academico/convocatorias/${c.identificador}/lista-aula/pdf`}
                            permiso="matriculas.exportar-listas"
                            etiquetaPdf="Lista PDF"
                          />
                        </div>
                      }
                    >
                      {c.matriculados.length === 0 ? (
                        <p className="text-sm text-panel-muted">Todavía no hay estudiantes matriculados en esta edición.</p>
                      ) : (
                        <Tabla plana titulo={`Matriculados en ${c.codigo}`} columnas={['Estudiante', 'Matrícula', 'Cobro', 'Fecha', { texto: 'Contacto', derecha: true }]}>
                          {c.matriculados.map((m) => {
                            const estCobro = m.obligacion ? ESTADOS_COBRO[m.obligacion.estado] : null;
                            return (
                              <tr key={m.id}>
                                <td className="px-4 py-3">
                                  <Link href={`/admin/academico/matriculas/${m.id}`} className="font-semibold text-academico-700 hover:underline">
                                    #{m.id} · {m.estudiante?.nombre ?? 'Sin estudiante'}
                                  </Link>
                                  {m.estudiante ? (
                                    <div className="text-xs text-panel-muted">
                                      DNI <span className="font-mono">{m.estudiante.dni}</span> ·{' '}
                                      <Link href={`/admin/academico/estudiantes/${m.estudiante.id}`} className="hover:underline">Ver ficha</Link>
                                    </div>
                                  ) : null}
                                </td>
                                <td className="px-4 py-3">
                                  <Insignia color={colorEstado(m.estado)}>{etiqueta('estadoMatricula', m.estado)}</Insignia>
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  {m.obligacion && estCobro ? (
                                    <Link href={`/admin/academico/pagos/${m.obligacion.identificador}`} className="inline-flex flex-col gap-0.5 hover:underline">
                                      <span><Insignia color={estCobro.color}>{estCobro.texto}</Insignia></span>
                                      {Number.parseFloat(m.obligacion.saldo) > 0 ? (
                                        <span className="text-xs text-panel-muted">Saldo: {moneda(m.obligacion.saldo)}</span>
                                      ) : null}
                                    </Link>
                                  ) : (
                                    <span className="text-xs text-panel-muted">Sin obligación</span>
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(m.fecha)}</td>
                                <td className="px-4 py-3">
                                  <div className="flex justify-end">
                                    {m.estudiante ? (
                                      <BotonesContacto
                                        compacto
                                        telefono={m.estudiante.telefono}
                                        email={m.estudiante.email}
                                        mensajeWa={mensajeBienvenida({
                                          nombre: m.estudiante.nombre,
                                          curso: c.curso?.nombre ?? c.nombre ?? c.codigo,
                                          edicion: c.codigo,
                                          enlaceGrupo: c.curso?.enlace_grupo_whatsapp,
                                        })}
                                        asuntoCorreo={`Edición ${c.codigo}`}
                                        cuerpoCorreo={mensajeBienvenida({
                                          nombre: m.estudiante.nombre,
                                          curso: c.curso?.nombre ?? c.nombre ?? c.codigo,
                                          edicion: c.codigo,
                                          enlaceGrupo: c.curso?.enlace_grupo_whatsapp,
                                        })}
                                      />
                                    ) : '—'}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </Tabla>
                      )}
                    </Seccion>
                  ),
                } satisfies ElementoPestana,
              ]
            : []),
          {
            id: 'espera',
            etiqueta: 'Lista de espera',
            contenido: (
              <Suspense fallback={<div className="h-40 animate-pulse rounded-xl border border-panel-border bg-panel-surface" aria-busy="true" aria-label="Cargando lista de espera" />}>
                <ListaEsperaDeLaEdicion identificador={id} />
              </Suspense>
            ),
          },
          {
            id: 'certificados',
            etiqueta: 'Certificados',
            contenido: (
              <Suspense fallback={<div className="h-40 animate-pulse rounded-xl border border-panel-border bg-panel-surface" aria-busy="true" aria-label="Cargando certificados" />}>
                <CertificadosDeLaEdicion convocatoria={c} />
              </Suspense>
            ),
          },
        ]}
      />
    </>
  );
}

/** Lista de espera de la edición (`convocatorias.ver`; agregar y quitar, con `matriculas.crear`). */
async function ListaEsperaDeLaEdicion({ identificador }: { identificador: string }) {
  const resultado = await consultarPanel<{ data: ListaEsperaVista }>(`academico/convocatorias/${identificador}/lista-espera`, `${LISTADO}/${identificador}#espera`);
  return (
    <Seccion id="titulo-espera" titulo="Lista de espera" descripcion="Personas que esperan un cupo, en orden de llegada. Solo se anota a alguien cuando la edición está llena.">
      {resultado.estado === 'ok' ? <PanelListaEspera convocatoria={identificador} datos={resultado.datos.data} /> : <EstadoError texto="No se pudo cargar la lista de espera." />}
    </Seccion>
  );
}

/** Certificados emitidos de esta edición + emisión en lote (solo si el usuario tiene `certificados.ver`). */
async function CertificadosDeLaEdicion({ convocatoria: c }: { convocatoria: ConvocatoriaDetalle }) {
  const resultado = await consultarPanel<{ data: CertificadoResumen[]; meta: { total: number } }>(
    `academico/certificados?convocatoria=${encodeURIComponent(c.identificador)}&per_page=100`,
    `${LISTADO}/${c.identificador}`,
  );
  if (resultado.estado === 'prohibido') return null;
  if (resultado.estado !== 'ok') {
    return <EstadoError texto="No se pudieron cargar los certificados de esta edición." />;
  }

  const lista = resultado.datos.data;
  const total = resultado.datos.meta.total;

  return (
    <Seccion
      id="titulo-certificados"
      titulo={`Certificados (${total})`}
      descripcion="Emite diplomas en lote para los matriculados sin deuda pendiente, o descarga cada PDF."
      acciones={<BotonEmitirLoteCertificados convocatoriaId={c.identificador} codigoEdicion={c.codigo} />}
    >
      {lista.length === 0 ? (
        <p className="text-sm text-panel-muted">
          Todavía no se han emitido certificados para esta edición. Usa el botón superior para emitir en lote a los estudiantes elegibles.
        </p>
      ) : (
        <Tabla
          plana
          titulo={`Certificados de ${c.codigo}`}
          columnas={['Código', 'Estudiante', 'Estado', 'Emitido', { texto: 'Acciones', derecha: true }]}
        >
          {lista.map((cert) => (
            <tr key={cert.identificador}>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-sm font-semibold text-panel-ink">
                {cert.codigo}
              </td>
              <td className="px-4 py-3">
                <div className="font-medium text-panel-ink">{cert.estudiante.nombre}</div>
                <div className="font-mono text-xs text-panel-muted">DNI {cert.estudiante.dni}</div>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <Insignia color={cert.estado === 'emitido' ? 'verde' : 'rojo'}>
                  {cert.estado_etiqueta}
                </Insignia>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-panel-muted">
                {fecha(cert.emitido_en)}
              </td>
              <td className="px-4 py-3">
                <AccionesFilaCertificado
                  identificador={cert.identificador}
                  codigo={cert.codigo}
                  anulado={cert.estado === 'anulado'}
                />
              </td>
            </tr>
          ))}
        </Tabla>
      )}
      {total > lista.length ? (
        <p className="mt-3 text-xs text-panel-muted">
          Se muestran {lista.length} de {total}.{' '}
          <Link href={`/admin/academico/certificados?convocatoria=${c.identificador}`} className="font-semibold text-academico-700 hover:underline">Ver todos</Link>
        </p>
      ) : null}
    </Seccion>
  );
}
