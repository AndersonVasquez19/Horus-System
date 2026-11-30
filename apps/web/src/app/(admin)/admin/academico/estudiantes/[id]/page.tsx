import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Suspense } from 'react';
import { AccionesEstudiante } from '@/components/academico/acciones-estudiante';
import { AccionesFilaCertificado } from '@/components/academico/acciones-certificado';
import { HistorialAcademico } from '@/components/academico/historial-academico';
import { BotonMatricularEstudiante } from '@/components/academico/modal-matricula';
import { FormularioNotaSeguimiento } from '@/components/academico/nota-seguimiento';
import { Alerta } from '@/components/shared/ui/alerta';
import { BotonesContacto, BotonesGrupoWhatsApp } from '@/components/shared/ui/acciones-contacto';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { EstadoError, EstadoProhibido, EstadoSinResultados } from '@/components/shared/ui/estados';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { EsqueletoFicha, ListaDatos, Seccion, Tabla } from '@/components/shared/ui/tabla';
import type { CertificadoResumen, EstudianteDetalle, NotaInternaEstudiante } from '@/features/academico/tipos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { mensajeEstudiante } from '@/lib/panel/contacto';
import { etiqueta, fecha, moneda } from '@/lib/panel/formato';

export const metadata = { title: 'Ficha del estudiante · Gestión académica' };

// Ver la nota de cursos/[id]: la Navbar pública del layout raíz bloquea el prerender de rutas dinámicas.
export const instant = false;

const LISTADO = '/admin/academico/estudiantes';

export default function EstudianteDetallePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<EsqueletoFicha etiqueta="Cargando el estudiante" />}>
      <Ficha params={params} />
    </Suspense>
  );
}

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const volver = (
    <Link href={LISTADO} className="inline-flex items-center gap-1 text-sm font-semibold text-academico-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Volver a estudiantes
    </Link>
  );

  if (!/^\d{1,10}$/.test(id)) return <EstadoSinResultados titulo="El estudiante no existe" accion={volver} />;

  const resultado = await consultarPanel<{ data: EstudianteDetalle }>(`academico/estudiantes/${id}`, `${LISTADO}/${id}`);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin/academico" />;
  if (resultado.estado === 'no_encontrado') return <EstadoSinResultados titulo="El estudiante no existe" accion={volver} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." accion={volver} />;

  const estudiante = resultado.datos.data;
  const nombre = `${estudiante.nombres} ${estudiante.apellidos}`;

  return (
    <>
      <EncabezadoPagina
        titulo={nombre}
        descripcion={`DNI ${estudiante.dni}`}
        migas={[
          { etiqueta: 'Inicio', href: '/admin/academico' },
          { etiqueta: 'Estudiantes', href: LISTADO },
          { etiqueta: estudiante.dni },
        ]}
        acciones={<AccionesEstudiante estudiante={estudiante} />}
      />

      {estudiante.eliminado ? (
        <Alerta tipo="aviso" className="mb-6">Este estudiante está eliminado: no aparece en los listados ni puede matricularse. Puedes restaurarlo desde las acciones.</Alerta>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Seccion
          id="titulo-datos"
          titulo="Datos personales"
          acciones={
            <div className="flex flex-wrap gap-1">
              <Insignia color={colorEstado(estudiante.estado)}>{etiqueta('estadoEstudiante', estudiante.estado)}</Insignia>
              {estudiante.eliminado ? <Insignia color="rojo">Eliminado</Insignia> : null}
            </div>
          }
        >
          <ListaDatos
            filas={[
              ['DNI', estudiante.dni],
              ['Correo', estudiante.email ?? '—'],
              ['Teléfono', estudiante.telefono ?? '—'],
              ['Nacimiento', fecha(estudiante.fecha_nacimiento)],
              ['Dirección', estudiante.direccion ?? '—'],
              ['Registrado', fecha(estudiante.creado_en)],
              ['Última actualización', fecha(estudiante.actualizado_en)],
            ]}
          />
          <div className="mt-4 border-t border-panel-border pt-3">
            <BotonesContacto
              telefono={estudiante.telefono}
              email={estudiante.email}
              mensajeWa={mensajeEstudiante({ nombre })}
              asuntoCorreo="Horus Group · Contacto académico"
            />
          </div>
        </Seccion>

        {estudiante.matriculas ? (
          <Seccion
            id="titulo-matriculas"
            titulo="Matrículas"
            descripcion="Historial de matrículas del estudiante, incluidas las anuladas."
            className="xl:col-span-2"
            sinRelleno
            acciones={
              !estudiante.eliminado && estudiante.estado === 'activo' ? (
                <BotonMatricularEstudiante estudianteId={estudiante.id} />
              ) : null
            }
          >
            {estudiante.matriculas.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-panel-muted">Este estudiante todavía no tiene matrículas.</p>
            ) : (
              <Tabla plana titulo={`Matrículas de ${nombre}`} columnas={['Curso y edición', 'Fecha', 'Estado', 'Pago']}>
                    {estudiante.matriculas.map((matricula) => (
                      <tr key={matricula.id}>
                        <td className="px-4 py-3">
                          <Link href={`/admin/academico/matriculas/${matricula.id}`} className="font-medium text-panel-text hover:text-academico-800 hover:underline">
                            {matricula.curso?.nombre ?? 'Curso no disponible'}
                          </Link>
                          {matricula.curso ? (
                            <p className="text-xs text-panel-muted">
                              {matricula.curso.codigo}
                              {matricula.convocatoria ? (
                                <>
                                  {' · '}
                                  <Link href={`/admin/academico/convocatorias/${matricula.convocatoria.identificador}`} className="hover:text-academico-700 hover:underline">
                                    Edición {matricula.convocatoria.codigo}
                                  </Link>
                                </>
                              ) : ' · Sin edición'}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(matricula.fecha)}</td>
                        <td className="px-4 py-3">
                          <div className="space-y-1.5">
                            <Insignia color={colorEstado(matricula.estado)}>{etiqueta('estadoMatricula', matricula.estado)}</Insignia>
                            {matricula.curso?.enlace_grupo_whatsapp ? (
                              <BotonesGrupoWhatsApp enlace={matricula.curso.enlace_grupo_whatsapp} compacto />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {matricula.estado === 'anulada' ? (
                            <span className="text-panel-muted">—</span>
                          ) : matricula.estado_cobro === 'pagada' ? (
                            <Link href={`/admin/academico/matriculas/${matricula.id}`} className="inline-flex flex-col gap-0.5 hover:underline">
                              <Insignia color="verde">Pagado</Insignia>
                              {matricula.pagado ? <span className="tabular-nums text-panel-muted">{moneda(matricula.pagado)}</span> : null}
                            </Link>
                          ) : matricula.estado_cobro === 'parcial' || matricula.estado_cobro === 'pendiente' ? (
                            <Link href={`/admin/academico/matriculas/${matricula.id}`} className="inline-flex flex-col gap-0.5 hover:underline">
                              <Insignia color="ambar">
                                {matricula.saldo ? `Pendiente ${moneda(matricula.saldo)}` : 'Pendiente'}
                              </Insignia>
                              {matricula.pagado && Number(matricula.pagado) > 0 ? (
                                <span className="tabular-nums text-panel-muted">Pagado {moneda(matricula.pagado)}</span>
                              ) : null}
                            </Link>
                          ) : (
                            <Link href={`/admin/academico/matriculas/${matricula.id}`} className="text-panel-muted hover:text-academico-700 hover:underline">
                              Ver detalle
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}

</Tabla>
            )}
          </Seccion>
        ) : null}

        <Suspense fallback={null}>
          <CertificadosDelEstudiante estudianteId={estudiante.id} volver={`${LISTADO}/${estudiante.id}`} />
        </Suspense>

        <Suspense fallback={<p className="text-sm text-panel-muted xl:col-span-3" aria-busy="true">Cargando las notas internas…</p>}>
          <NotasInternas estudianteId={estudiante.id} volver={`${LISTADO}/${estudiante.id}`} />
        </Suspense>

        <Seccion id="titulo-historial" titulo="Historial" descripcion="Operaciones registradas en la auditoría." className="xl:col-span-3">
          <HistorialAcademico entidad="estudiante" eventos={estudiante.historial} />
        </Seccion>
      </div>
    </>
  );
}

const NOTAS_POR_PAGINA = 20;

/** Notas internas de seguimiento (`estudiantes.ver`; agregar exige `estudiantes.crear` o `estudiantes.editar`). */
async function NotasInternas({ estudianteId, volver }: { estudianteId: number; volver: string }) {
  const res = await consultarPanel<{ data: NotaInternaEstudiante[]; meta: { total: number } }>(
    `academico/estudiantes/${estudianteId}/notas?per_page=${NOTAS_POR_PAGINA}`,
    volver,
  );
  if (res.estado === 'prohibido') return null;

  return (
    <Seccion id="titulo-notas" titulo="Notas internas" descripcion="Solo las ve el personal del panel. No se editan ni se borran." className="xl:col-span-3">
      <div className="space-y-4">
        <FormularioNotaSeguimiento estudianteId={estudianteId} />
        {res.estado !== 'ok' ? (
          <Alerta tipo="error">No se pudieron cargar las notas. Inténtalo de nuevo en unos minutos.</Alerta>
        ) : res.datos.data.length === 0 ? (
          <p className="text-sm text-panel-muted">Todavía no hay notas internas.</p>
        ) : (
          <>
            <ol className="space-y-2">
              {res.datos.data.map((nota) => (
                <li key={nota.identificador} className="rounded-lg border border-panel-border p-3 text-sm">
                  <p className="whitespace-pre-line text-panel-text">{nota.texto}</p>
                  <p className="mt-1 text-xs text-panel-muted">
                    {nota.creado ? fecha(nota.creado) : '—'}
                    {nota.autor ? ` · ${nota.autor}` : ''}
                  </p>
                </li>
              ))}
            </ol>
            {res.datos.meta.total > res.datos.data.length ? (
              <p className="text-xs text-panel-muted">Se muestran las {res.datos.data.length} notas más recientes de {res.datos.meta.total}.</p>
            ) : null}
          </>
        )}
      </div>
    </Seccion>
  );
}

/** Certificados emitidos del estudiante (solo visible si el rol tiene `certificados.ver`). */
async function CertificadosDelEstudiante({ estudianteId, volver }: { estudianteId: number; volver: string }) {
  const res = await consultarPanel<{ data: CertificadoResumen[]; meta: { total: number } }>(
    `academico/certificados?estudiante_id=${estudianteId}&per_page=20`,
    volver,
  );
  if (res.estado === 'prohibido' || (res.estado === 'ok' && res.datos.data.length === 0)) return null;
  if (res.estado !== 'ok') {
    return <Alerta tipo="error" className="xl:col-span-3">No se pudieron cargar los certificados del estudiante.</Alerta>;
  }
  const total = res.datos.meta.total;

  return (
    <Seccion
      id="titulo-certificados"
      titulo={`Certificados emitidos (${total})`}
      descripcion="Diplomas emitidos a nombre de este estudiante."
      className="xl:col-span-3"
      sinRelleno
    >
      <Tabla plana titulo="Certificados del estudiante" columnas={['Código', 'Curso', 'Estado', 'Emitido', { texto: 'Acciones', derecha: true }]}>
        {res.datos.data.map((cert) => (
          <tr key={cert.identificador}>
            <td className="whitespace-nowrap px-4 py-3 font-mono text-sm font-semibold text-panel-text">{cert.codigo}</td>
            <td className="px-4 py-3 text-sm text-panel-text">{cert.curso.nombre}</td>
            <td className="whitespace-nowrap px-4 py-3">
              <Insignia color={cert.estado === 'emitido' ? 'verde' : 'rojo'}>{cert.estado_etiqueta}</Insignia>
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-xs text-panel-muted">{fecha(cert.emitido_en)}</td>
            <td className="px-4 py-3">
              <AccionesFilaCertificado identificador={cert.identificador} codigo={cert.codigo} anulado={cert.estado === 'anulado'} />
            </td>
          </tr>
        ))}
      </Tabla>
      {total > res.datos.data.length ? (
        <p className="border-t border-panel-border px-5 py-3 text-xs text-panel-muted">
          Se muestran {res.datos.data.length} de {total}.{' '}
          <Link href={`/admin/academico/certificados?estudiante_id=${estudianteId}`} className="font-semibold text-academico-700 hover:underline">Ver todos</Link>
        </p>
      ) : null}
    </Seccion>
  );
}
