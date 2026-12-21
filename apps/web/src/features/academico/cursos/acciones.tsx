'use client';

import { BookPlus, CalendarDays, ExternalLink, Eye, Globe, Link2, MessageSquareText, Trash2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useAvisos } from '@/components/shared/ui/avisos';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Boton } from '@/components/shared/ui/boton';
import { Button } from '@/components/ui/button';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Seccion } from '@/components/panel/seccion';
import { MenuEntidad } from '@/features/academico/comun/menu-entidad';
import type { CursoDetalle, CursoResumen } from '@/features/academico/tipos';
import { rutas } from '@/lib/panel/rutas';
import { copiarAlPortapapeles, mensajeFichaCurso } from '@/lib/panel/whatsapp-plantillas';
import { FormularioCurso } from './formulario-curso';
import { estadoWeb, EXPLICACION_OCULTA } from './publicacion/comun';

/** Sección del catálogo público donde aparece un curso publicado (web pública, fuera del panel). */
const RUTA_CATALOGO_PUBLICO = '/educacion/cursos#catalogo-cursos';

function urlCatalogoPublico(): string {
  return typeof window === 'undefined' ? RUTA_CATALOGO_PUBLICO : `${window.location.origin}${RUTA_CATALOGO_PUBLICO}`;
}

/** «Nuevo curso»: formulario en un diálogo. Un curso activo creado por quien puede publicar sigue a su ficha pública. */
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
      <Boton icono={<BookPlus aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nuevo curso
      </Boton>
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar curso" descripcion="La ficha pública se autoriza aparte, desde «Publicación web»." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioCurso
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(curso, mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            if (puedePublicar && curso.estado === 'activo') router.push(rutas.cursos.publicacion(curso.id, { preparar: true }));
            else router.refresh();
          }}
        />
      </Dialogo>
    </>
  );
}

/** Edición en un diálogo. Si el curso está publicado y cambia algo visible, avisa que la ficha pública no se actualiza sola. */
export function DialogoEditarCurso({ curso, onCerrar }: { curso: CursoDetalle; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [ocupado, setOcupado] = useState(false);

  return (
    <Dialogo abierto lado="centro" ancho="xl" titulo="Editar curso" descripcion={`${curso.codigo} · ${curso.nombre}`} onCerrar={onCerrar} bloqueado={ocupado}>
      <FormularioCurso
        curso={curso}
        onOcupado={setOcupado}
        onCancelar={onCerrar}
        onGuardado={(guardado, mensaje) => {
          onCerrar();
          mostrar('exito', mensaje);
          const cambioVisible =
            guardado.nombre !== curso.nombre ||
            guardado.modalidad !== curso.modalidad ||
            (guardado.horario ?? '') !== (curso.horario ?? '') ||
            guardado.duracion_horas !== curso.duracion_horas;
          if (curso.publicado && cambioVisible) mostrar('aviso', 'La ficha pública no se actualiza sola: revísala en «Publicación web».');
          router.refresh();
        }}
      />
    </Dialogo>
  );
}

/**
 * Lo que se comparte con quien pide informes: el mensaje para WhatsApp y, si la web lo muestra hoy, el enlace del catálogo
 * (la web no tiene una dirección por curso: la ficha se abre dentro del catálogo).
 */
export function CompartirCurso({ curso }: { curso: CursoDetalle }) {
  const { mostrar } = useAvisos();

  async function copiar(texto: string, exito: string) {
    const ok = await copiarAlPortapapeles(texto);
    mostrar(ok ? 'exito' : 'error', ok ? exito : 'No se pudo copiar.');
  }

  const informes = () =>
    mensajeFichaCurso({
      nombre: curso.nombre,
      modalidad: curso.modalidad,
      duracionHoras: curso.duracion_horas,
      precio: curso.precio,
      descripcion: curso.descripcion,
      urlPublica: curso.visible_en_web ? urlCatalogoPublico() : null,
    });

  return (
    <>
      <Boton variante="secundario" icono={<MessageSquareText aria-hidden="true" />} onClick={() => void copiar(informes(), 'Ficha del curso copiada para WhatsApp.')}>
        Copiar informes
      </Boton>
      {curso.visible_en_web ? (
        <Boton variante="secundario" icono={<Link2 aria-hidden="true" />} onClick={() => void copiar(urlCatalogoPublico(), 'Enlace del catálogo público copiado.')}>
          Copiar enlace del catálogo
        </Boton>
      ) : null}
    </>
  );
}

/**
 * «Publicación web» en la ficha del curso: qué ve hoy el público y el acceso directo a la ficha pública (con
 * `cursos.publicar`). Sin ese permiso solo informa.
 */
export function SeccionPublicacionWeb({ curso }: { curso: CursoDetalle }) {
  const puedePublicar = usePuede('cursos.publicar');
  const motivo = curso.motivo_oculta;

  return (
    <Seccion
      id="ficha-publicacion-web"
      titulo="Publicación web"
      descripcion="La ficha pública que se muestra en el sitio web y en el chatbot."
      acciones={<EtiquetaEstado dominio="publicacionWeb" valor={estadoWeb(curso)} />}
    >
      <div className="space-y-3">
        <p className="max-w-3xl text-sm text-muted-foreground">
          {curso.visible_en_web ? 'La web muestra este curso hoy.' : motivo ? EXPLICACION_OCULTA[motivo] : 'La ficha no está publicada.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {puedePublicar && !curso.eliminado ? (
            <Button asChild variant="outline" size="sm">
              <Link href={rutas.cursos.publicacion(curso.id)}>
                <Globe aria-hidden="true" />
                Gestionar publicación web
              </Link>
            </Button>
          ) : null}
          {curso.visible_en_web ? (
            <Button asChild variant="outline" size="sm">
              <a href={RUTA_CATALOGO_PUBLICO} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                Ver en la web
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </Seccion>
  );
}

const EXPLICACION_ELIMINAR = (
  <p>
    El curso se oculta de los listados y de las nuevas matrículas, pero su historial se conserva y se puede restaurar desde la pestaña
    «Eliminados». Si tiene matrículas vigentes, primero hay que anularlas; si tiene convocatorias abiertas o en curso, primero hay que cerrarlas o
    cancelarlas.
  </p>
);

/** «Eliminar curso» en la ficha: misma confirmación y mismo permiso que el menú ⋯ de la fila; al terminar vuelve al listado. */
export function SeccionEliminarCurso({ curso }: { curso: CursoDetalle }) {
  const puede = usePuede('cursos.eliminar');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!puede || curso.eliminado) return null;

  async function eliminar() {
    setOcupado(true);
    setError(null);
    const r = await ejecutar<{ message: string }>(`academico/cursos/${curso.id}`, 'DELETE');
    setOcupado(false);
    if (!r.ok) return setError(r.error.message);
    setAbierto(false);
    mostrar('exito', r.datos.message);
    router.push(rutas.cursos.listado());
    router.refresh();
  }

  return (
    <Seccion id="ficha-eliminar" titulo="Eliminar curso" descripcion="Lo oculta de listados y matrículas; se puede restaurar desde «Eliminados».">
      <div className="flex flex-wrap gap-2">
        <Boton variante="peligro" icono={<Trash2 aria-hidden="true" />} onClick={() => { setError(null); setAbierto(true); }}>
          Eliminar curso
        </Boton>
      </div>
      <DialogoConfirmacion
        abierto={abierto}
        titulo={`¿Eliminar el curso ${curso.codigo}?`}
        texto={EXPLICACION_ELIMINAR}
        confirmar="Eliminar"
        peligro
        cargando={ocupado}
        error={error}
        onConfirmar={() => void eliminar()}
        onCerrar={() => setAbierto(false)}
      />
    </Seccion>
  );
}

/**
 * Menú ⋯ de una fila de Cursos: ver la ficha, editar, publicación web, matricular, ver sus convocatorias, copiar el código
 * y eliminar o restaurar. Cada ítem aparece solo con su permiso.
 */
export function MenuFilaCurso({ curso, hrefFicha }: { curso: CursoResumen; hrefFicha: string }) {
  const puedeEditar = usePuede('cursos.editar');
  const puedePublicar = usePuede('cursos.publicar');
  const puedeMatricular = usePuede('matriculas.crear');
  const puedeVerConvocatorias = usePuede('convocatorias.ver');
  const puedeEliminar = usePuede('cursos.eliminar');
  const puedeRestaurar = usePuede('cursos.restaurar');
  const vigente = !curso.eliminado;

  const elementos: ElementoMenuFila[] = [
    { tipo: 'enlace', etiqueta: 'Ver ficha', href: hrefFicha, icono: Eye },
    ...(vigente && puedePublicar ? [{ tipo: 'enlace' as const, etiqueta: 'Publicación web', href: rutas.cursos.publicacion(curso.id), icono: Globe }] : []),
    ...(vigente && curso.estado === 'activo' && puedeMatricular
      ? [{ tipo: 'enlace' as const, etiqueta: 'Matricular', href: rutas.matriculas.nueva({ curso_id: curso.id }), icono: UserPlus }]
      : []),
    ...(puedeVerConvocatorias
      ? [{ tipo: 'enlace' as const, etiqueta: 'Ver convocatorias', href: rutas.convocatorias.listado({ curso_id: curso.id }), icono: CalendarDays }]
      : []),
    { tipo: 'copiar', etiqueta: 'Copiar código', valor: curso.codigo, aviso: `Código ${curso.codigo} copiado.` },
  ];

  return (
    <MenuEntidad<CursoDetalle>
      etiqueta={`Más acciones para curso ${curso.codigo}`}
      recurso={`academico/cursos/${curso.id}`}
      eliminado={curso.eliminado}
      elementos={elementos}
      edicion={puedeEditar ? (detalle, cerrar) => <DialogoEditarCurso curso={detalle} onCerrar={cerrar} /> : undefined}
      retiro={{
        verbo: 'Eliminar',
        icono: Trash2,
        pregunta: `¿Eliminar el curso ${curso.codigo}?`,
        explicacion: EXPLICACION_ELIMINAR,
        preguntaRestaurar: '¿Restaurar el curso?',
        explicacionRestaurar: <p>Volverá a aparecer en los listados y en las nuevas matrículas si su estado es «Activo».</p>,
        puedeRetirar: puedeEliminar,
        puedeRestaurar,
      }}
    />
  );
}
