'use client';

import { ArchiveRestore, Archive, BookPlus, CalendarDays, Globe, Link2, MessageSquareText, Pencil, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { BotonAccionFila, EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { CursoDetalle, CursoResumen } from '@/features/academico/tipos';
import { copiarAlPortapapeles, mensajeFichaCurso } from '@/lib/panel/whatsapp-plantillas';
import { IconoVer } from '@/components/shared/ficha/icono-ver';
import { FormularioCurso } from './formulario-curso';

const RUTA_CATALOGO_PUBLICO = '/educacion/cursos#catalogo-cursos';

function urlCatalogoPublico(): string {
  if (typeof window === 'undefined') return RUTA_CATALOGO_PUBLICO;
  return `${window.location.origin}${RUTA_CATALOGO_PUBLICO}`;
}

/** Botón «Nuevo curso» del listado: abre el formulario en un diálogo y, al guardar, la ficha del curso creado. */
export function BotonNuevoCurso() {
  const puede = usePuede('cursos.crear');
  const puedePublicar = usePuede('cursos.publicar');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Boton icono={<BookPlus className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nuevo curso
      </Boton>
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar curso" descripcion="La ficha pública se autoriza aparte, desde «Publicación web»." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioCurso
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(curso, mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            if (puedePublicar && curso.estado === 'activo') {
              router.push(`/admin/academico/cursos/${curso.id}/publicacion?preparar=1`);
            } else {
              router.refresh();
            }
          }}
        />
      </Dialogo>
    </>
  );
}

type Confirmacion = 'archivar' | 'restaurar' | null;

/** Lo que se comparte con quien pide informes: mensaje para WhatsApp, enlace público y grupo del curso. */
export function CompartirCurso({ curso }: { curso: CursoDetalle }) {
  const { mostrar } = useAvisos();

  async function copiarInformes() {
    const ok = await copiarAlPortapapeles(
      mensajeFichaCurso({
        nombre: curso.nombre,
        modalidad: curso.modalidad,
        duracionHoras: curso.duracion_horas,
        precio: curso.precio,
        descripcion: curso.descripcion,
        urlPublica: curso.publicado ? urlCatalogoPublico() : null,
      }),
    );
    mostrar(ok ? 'exito' : 'error', ok ? 'Ficha del curso copiada para WhatsApp.' : 'No se pudo copiar.');
  }

  async function copiarEnlacePublico() {
    const ok = await copiarAlPortapapeles(urlCatalogoPublico());
    mostrar(ok ? 'exito' : 'error', ok ? 'Enlace del catálogo público copiado.' : 'No se pudo copiar el enlace.');
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Boton variante="secundario" icono={<MessageSquareText className="h-4 w-4" aria-hidden="true" />} onClick={() => void copiarInformes()}>
          Copiar informes
        </Boton>
        {curso.publicado ? (
          <Boton variante="secundario" icono={<Link2 className="h-4 w-4" aria-hidden="true" />} onClick={() => void copiarEnlacePublico()}>
            Copiar enlace público
          </Boton>
        ) : null}
      </div>
    </div>
  );
}

/** Menú de acciones por fila en el listado de Cursos (ver ficha, editar, publicación web, matricular, ediciones, archivar/restaurar). */
export function MenuFilaCurso({ curso, href }: { curso: CursoResumen; href: string }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeEditar = usePuede('cursos.editar');
  const puedePublicar = usePuede('cursos.publicar');
  const puedeMatricular = usePuede('matriculas.crear');
  const puedeVerEdiciones = usePuede('convocatorias.ver');
  const puedeEliminar = usePuede('cursos.eliminar');
  const puedeRestaurar = usePuede('cursos.restaurar');

  const [detalleEdicion, setDetalleEdicion] = useState<CursoDetalle | null>(null);
  const [cargando, setCargando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [error, setError] = useState<string | null>(null);

  async function abrirEdicion() {
    setCargando(true);
    const resultado = await ejecutar<{ data: CursoDetalle }>(`academico/cursos/${curso.id}`, 'GET');
    setCargando(false);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    setDetalleEdicion(resultado.datos.data);
  }

  async function confirmar() {
    if (confirmacion === null) return;
    setOcupado(true);
    setError(null);
    const resultado = confirmacion === 'archivar'
      ? await ejecutar<{ message: string }>(`academico/cursos/${curso.id}`, 'DELETE')
      : await ejecutar<{ message: string }>(`academico/cursos/${curso.id}/restaurar`, 'POST');
    setOcupado(false);

    if (!resultado.ok) {
      setError(resultado.error.message);
      return;
    }
    setConfirmacion(null);
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  const cerrarConfirmacion = () => {
    setConfirmacion(null);
    setError(null);
  };

  return (
    <>
      <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
        <EnlaceAccionFila href={href} etiqueta="Ver" nombre={`Ver el curso ${curso.codigo}`} icono={<IconoVer />} tono="primario" sinDesplazar />
        {!curso.eliminado ? (
          <>
            {puedeEditar ? (
              <BotonAccionFila
                etiqueta={`Editar ${curso.codigo}`}
                icono={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
                disabled={cargando}
                onClick={() => void abrirEdicion()}
              />
            ) : null}
            {puedePublicar ? (
              <EnlaceAccionFila
                href={`/admin/academico/cursos/${curso.id}/publicacion`}
                etiqueta={`Publicación web de ${curso.codigo}`}
                icono={<Globe className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
              />
            ) : null}
            {curso.estado === 'activo' && puedeMatricular ? (
              <EnlaceAccionFila
                href={`/admin/academico/matriculas/nueva?curso_id=${curso.id}`}
                etiqueta={`Matricular en ${curso.codigo}`}
                icono={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
              />
            ) : null}
            {puedeVerEdiciones ? (
              <EnlaceAccionFila
                href={`/admin/academico/convocatorias?curso_id=${curso.id}`}
                etiqueta={`Ver convocatorias de ${curso.codigo}`}
                icono={<CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
              />
            ) : null}
            {puedeEliminar ? (
              <BotonAccionFila
                etiqueta={`Archivar ${curso.codigo}`}
                icono={<Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                tono="peligro"
                soloIcono
                onClick={() => setConfirmacion('archivar')}
              />
            ) : null}
          </>
        ) : puedeRestaurar ? (
          <BotonAccionFila
            etiqueta={`Restaurar ${curso.codigo}`}
            icono={<ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />}
            tono="verde"
            soloIcono
            onClick={() => setConfirmacion('restaurar')}
          />
        ) : null}
      </div>

      {detalleEdicion ? (
        <Dialogo abierto lado="centro" ancho="xl" titulo="Editar curso" descripcion={`${detalleEdicion.codigo} · ${detalleEdicion.nombre}`} onCerrar={() => setDetalleEdicion(null)} bloqueado={ocupado}>
          <FormularioCurso
            curso={detalleEdicion}
            onOcupado={setOcupado}
            onCancelar={() => setDetalleEdicion(null)}
            onGuardado={(guardado, mensaje) => {
              const anterior = detalleEdicion;
              setDetalleEdicion(null);
              mostrar('exito', mensaje);
              const cambioVisible = guardado.nombre !== anterior.nombre || guardado.modalidad !== anterior.modalidad
                || (guardado.horario ?? '') !== (anterior.horario ?? '') || guardado.duracion_horas !== anterior.duracion_horas;
              if (anterior.publicado && cambioVisible) {
                mostrar('aviso', 'La ficha pública no se actualiza sola: revísala en «Publicación web».');
              }
              router.refresh();
            }}
          />
        </Dialogo>
      ) : null}

      <DialogoConfirmacion
        abierto={confirmacion !== null}
        titulo={confirmacion === 'restaurar' ? '¿Restaurar el curso?' : '¿Archivar el curso?'}
        texto={
          confirmacion === 'restaurar' ? (
            <p>Volverá a aparecer en los listados y en las nuevas matrículas si su estado es «Activo».</p>
          ) : (
            <p>
              Dejará de aparecer en los listados y en las nuevas matrículas. Su historial se conserva y puede restaurarse. Si tiene
              matrículas vigentes, primero hay que anularlas.
            </p>
          )
        }
        confirmar={confirmacion === 'restaurar' ? 'Restaurar' : 'Archivar'}
        peligro={confirmacion === 'archivar'}
        cargando={ocupado}
        error={error}
        onConfirmar={confirmar}
        onCerrar={cerrarConfirmacion}
      />
    </>
  );
}
