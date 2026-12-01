'use client';

import { ArchiveRestore, Archive, BookPlus, Copy, Link2, MessageSquareText, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { BotonesGrupoWhatsApp } from '@/components/shared/ui/acciones-contacto';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { MenuFila } from '@/components/shared/ui/menu-fila';
import type { CursoDetalle } from '@/features/academico/tipos';
import { rutaFichaCurso } from '@/lib/panel/ficha-curso';
import { copiarAlPortapapeles, mensajeFichaCurso } from '@/lib/panel/whatsapp-plantillas';
import { IconoVer } from '@/components/shared/ficha/icono-ver';
import { FormularioCurso } from './formulario-curso';

const RUTA_CATALOGO_PUBLICO = '/educacion/cursos#catalogo-cursos';

function urlCatalogoPublico(): string {
  if (typeof window === 'undefined') return RUTA_CATALOGO_PUBLICO;
  return `${window.location.origin}${RUTA_CATALOGO_PUBLICO}`;
}

/** Duplica un curso y abre la ficha de la copia. */
function useDuplicarCurso(cursoId: number) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [duplicando, setDuplicando] = useState(false);

  async function duplicar() {
    setDuplicando(true);
    const resultado = await ejecutar<{ message: string; data: { id: number } }>(`academico/cursos/${cursoId}/duplicar`, 'POST');
    setDuplicando(false);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    mostrar('exito', resultado.datos.message);
    router.push(rutaFichaCurso(resultado.datos.data.id, window.location.search), { scroll: false });
  }

  return { duplicando, duplicar };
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
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar curso" descripcion="La ficha pública se autoriza aparte, desde el detalle del curso." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioCurso
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(curso, mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            // Quien puede publicar llega a la ficha pública con los datos del curso ya propuestos para revisarlos.
            const publicar = puedePublicar && curso.estado === 'activo';
            router.push(rutaFichaCurso(curso.id, window.location.search, publicar ? { pestana: 'publicacion', preparar: true } : {}), { scroll: false });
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
      {curso.enlace_grupo_whatsapp ? (
        <div>
          <p className="mb-1.5 text-xs font-medium text-panel-muted">Grupo de WhatsApp</p>
          <BotonesGrupoWhatsApp enlace={curso.enlace_grupo_whatsapp} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Barra de acciones de la ficha: a la izquierda lo que se hace con el curso (`children`), a la derecha lo que lo cambia.
 * Archivar queda en «Más», apartado. Un curso archivado solo ofrece restaurarlo.
 */
export function AccionesCurso({ curso, children }: { curso: CursoDetalle; children?: ReactNode }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const puedeCrear = usePuede('cursos.crear');
  const puedeEditar = usePuede('cursos.editar');
  const puedeEliminar = usePuede('cursos.eliminar');
  const puedeRestaurar = usePuede('cursos.restaurar');
  const [editando, setEditando] = useState(false);
  const { duplicando, duplicar } = useDuplicarCurso(curso.id);
  const [ocupado, setOcupado] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [error, setError] = useState<string | null>(null);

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
      <div className="flex flex-wrap items-center gap-2">
        {curso.eliminado ? (
          puedeRestaurar ? (
            <Boton variante="secundario" icono={<ArchiveRestore className="h-4 w-4" aria-hidden="true" />} onClick={() => setConfirmacion('restaurar')}>
              Restaurar
            </Boton>
          ) : null
        ) : (
          <>
            {children}
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {puedeEditar ? (
                <Boton variante="secundario" icono={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditando(true)}>
                  Editar
                </Boton>
              ) : null}
              {puedeCrear ? (
                <Boton variante="secundario" icono={<Copy className="h-4 w-4" aria-hidden="true" />} onClick={() => void duplicar()} cargando={duplicando}>
                  Duplicar
                </Boton>
              ) : null}
              {puedeEliminar ? (
                <MenuFila
                  etiqueta="Más acciones del curso"
                  disparador={{ texto: 'Más' }}
                  elementos={[{ tipo: 'accion', etiqueta: 'Archivar curso', icono: Archive, peligro: true, onClick: () => setConfirmacion('archivar') }]}
                />
              ) : null}
            </div>
          </>
        )}
      </div>

      <Dialogo abierto={editando} lado="centro" ancho="xl" titulo="Editar curso" descripcion={`${curso.codigo} · ${curso.nombre}`} onCerrar={() => setEditando(false)} bloqueado={ocupado}>
        <FormularioCurso
          curso={curso}
          onOcupado={setOcupado}
          onCancelar={() => setEditando(false)}
          onGuardado={(guardado, mensaje) => {
            setEditando(false);
            mostrar('exito', mensaje);
            // La ficha pública nunca se actualiza sola: si cambió algo que la web muestra, se avisa para revisarla.
            const cambioVisible = guardado.nombre !== curso.nombre || guardado.modalidad !== curso.modalidad
              || (guardado.horario ?? '') !== (curso.horario ?? '') || guardado.duracion_horas !== curso.duracion_horas;
            if (curso.publicado && cambioVisible) {
              mostrar('aviso', 'La ficha pública no se actualiza sola: revísala en la pestaña «Publicación web».');
            }
            router.refresh();
          }}
        />
      </Dialogo>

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

/** Acción de cada fila del listado: abre la ficha, donde están todas las demás. */
export function MenuFilaCurso({ curso, href }: { curso: { codigo: string }; href: string }) {
  return (
    <div className="inline-flex items-center justify-end">
      <EnlaceAccionFila href={href} etiqueta="Ver" nombre={`Ver el curso ${curso.codigo}`} icono={<IconoVer />} sinDesplazar />
    </div>
  );
}
