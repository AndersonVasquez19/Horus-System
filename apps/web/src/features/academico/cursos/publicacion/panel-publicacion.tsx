'use client';

import { ExternalLink, Globe, GlobeLock, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { CursoDetalle, PublicacionCurso } from '@/features/academico/tipos';
import { Button } from '@/components/ui/button';
import { fecha, hoyLima, sumarDias } from '@/lib/panel/formato';
import { estadoWeb, EXPLICACION_OCULTA, vigenciaDe, type RespuestaPublicacion } from './comun';
import { FormularioFicha } from './formulario-ficha';
import { VistaFichaPublica } from './vista-ficha';

const suscribirVacio = () => () => {};

/** Sección pública donde aparecen los cursos publicados (la web no tiene una dirección por curso). */
const RUTA_CATALOGO_PUBLICO = '/educacion/cursos#catalogo-cursos';
/** Con menos de estos días de vigencia, se ofrece renovarla. */
const DIAS_PARA_RENOVAR = 7;

/**
 * Ficha pública del curso. La lee el servidor junto con el curso (una sola vez) y llega aquí ya resuelta; cada escritura
 * devuelve la ficha nueva. La revisión (ETag) se devuelve al escribir: si otra persona cambió la ficha, Laravel responde
 * 412, no se guarda nada y la página se vuelve a pedir para traer la vigente. La visibilidad real depende además de la
 * vigencia y de que el curso siga activo (lo decide el catálogo público).
 */
export function PanelPublicacion({ curso, publicacion, prepararAlCargar = false }: { curso: CursoDetalle; publicacion: PublicacionCurso; prepararAlCargar?: boolean }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  // Lo último que devolvió una escritura; si el servidor trae una lectura nueva (refresco), manda la del servidor.
  const [local, setLocal] = useState<{ base: PublicacionCurso; datos: PublicacionCurso } | null>(null);
  const datos = local !== null && local.base === publicacion ? local.datos : publicacion;
  const actualizar = (nuevo: PublicacionCurso) => setLocal({ base: publicacion, datos: nuevo });

  const [editando, setEditando] = useState(prepararAlCargar && publicacion.ficha === null && publicacion.publicable);
  const [renovar, setRenovar] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [errorRetiro, setErrorRetiro] = useState<string | null>(null);
  const hoy = useSyncExternalStore(suscribirVacio, hoyLima, () => null);

  async function retirar() {
    setOcupado(true);
    setErrorRetiro(null);
    const resultado = await ejecutar<RespuestaPublicacion>(`academico/cursos/${curso.id}/publicacion/retirar`, 'POST', { _revision: datos.revision });
    setOcupado(false);
    if (!resultado.ok) {
      setErrorRetiro(resultado.error.message);
      if (resultado.estado === 412) router.refresh();
      return;
    }
    setRetirando(false);
    mostrar('exito', resultado.datos.message ?? 'La ficha dejó de estar publicada.');
    actualizar(resultado.datos.data);
    router.refresh();
  }

  const ficha = datos.ficha;
  const { visible, motivo } = datos.visibilidad;
  const vigencia = ficha && hoy ? vigenciaDe(ficha, hoy) : null;
  // Publicada y vigente, pero a punto de terminar: se ofrece renovarla antes de que desaparezca de la web.
  const porVencer = ficha?.publicada === true && vigencia === 'vigente' && hoy !== null && ficha.vigente_hasta <= sumarDias(hoy, DIAS_PARA_RENOVAR);
  const puedeRenovar = ficha !== null && datos.publicable && (vigencia === 'vencida' || porVencer);
  const abrirFormulario = (conRenovacion: boolean) => {
    setRenovar(conRenovacion);
    setEditando(true);
  };
  const botonAutorizar = (
    <Boton icono={<Globe aria-hidden="true" />} onClick={() => abrirFormulario(false)} disabled={!datos.publicable}>
      {ficha === null ? 'Autorizar ficha' : ficha.publicada ? 'Editar ficha' : 'Revisar y publicar'}
    </Boton>
  );

  return (
    <div className="space-y-4">
      <Seccion
        id="titulo-ficha"
        titulo="Ficha pública"
        descripcion="Lo que se muestra en el sitio web. Solo cambia cuando autorizas y publicas."
        acciones={
          ficha ? (
            <>
              <EtiquetaEstado dominio="publicacionWeb" valor={estadoWeb({ visible_en_web: visible, motivo_oculta: motivo })} />
              {visible ? (
                <Button asChild variant="outline">
                  <a href={RUTA_CATALOGO_PUBLICO} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden="true" />
                    Ver en la web
                  </a>
                </Button>
              ) : null}
              {puedeRenovar ? (
                <Boton variante="secundario" icono={<RefreshCw aria-hidden="true" />} onClick={() => abrirFormulario(true)}>
                  Renovar vigencia
                </Boton>
              ) : null}
              {ficha.publicada ? (
                <Boton
                  variante="secundario"
                  icono={<GlobeLock aria-hidden="true" />}
                  onClick={() => {
                    setErrorRetiro(null);
                    setRetirando(true);
                  }}
                >
                  Retirar
                </Boton>
              ) : null}
              {botonAutorizar}
            </>
          ) : null
        }
      >
        <div className="space-y-3">
          {!datos.publicable ? (
            <Alerta tipo="aviso">
              {curso.eliminado ? 'El curso está eliminado.' : 'El curso no está activo.'} Solo se puede publicar un curso activo y no eliminado.
            </Alerta>
          ) : null}
          {datos.publicable && ficha && vigencia === 'programada' && ficha.publicada ? (
            <Alerta tipo="aviso">
              <strong>Publicación programada:</strong> se mostrará desde el {fecha(ficha.vigente_desde)}. Para mostrarla hoy, cambia «Vigente desde» a {hoy ? fecha(hoy) : 'hoy'} y vuelve a publicar.
            </Alerta>
          ) : null}
          {datos.publicable && ficha && vigencia === 'vencida' && ficha.publicada ? (
            <Alerta tipo="aviso">
              <strong>Publicación vencida:</strong> dejó de mostrarse después del {fecha(ficha.vigente_hasta)}. Usa «Renovar vigencia» para mostrarla de nuevo.
            </Alerta>
          ) : null}
          {datos.publicable && ficha && (motivo === 'autor_sin_permiso' || motivo === 'catalogo_apagado') ? (
            <Alerta tipo="aviso">
              <strong>La web no la muestra:</strong> {EXPLICACION_OCULTA[motivo]}
            </Alerta>
          ) : null}
          {datos.publicable && ficha && !ficha.publicada ? (
            <Alerta tipo="info">
              La ficha está guardada pero <strong>no se muestra</strong> en la web (borrador o retirada). Usa «Revisar y publicar» cuando esté lista.
            </Alerta>
          ) : null}
          {visible && ficha ? <p className="text-sm text-muted-foreground">Visible en la web hasta el {fecha(ficha.vigente_hasta)}, mientras el curso siga activo.</p> : null}
          {ficha === null ? (
            <EstadoVacio
              integrado
              titulo="Este curso todavía no tiene ficha pública"
              texto="Al autorizarla, el formulario se llena con el nombre, la descripción, la modalidad, la duración y el horario del curso."
              accion={botonAutorizar}
            />
          ) : null}
        </div>
      </Seccion>

      {ficha ? <VistaFichaPublica ficha={ficha} hoy={hoy} /> : null}

      <Dialogo
        abierto={editando}
        lado="centro"
        ancho="xl"
        titulo={ficha ? 'Editar ficha pública' : 'Autorizar ficha pública'}
        descripcion={`${curso.codigo} · ${curso.nombre}`}
        onCerrar={() => setEditando(false)}
        bloqueado={ocupado}
      >
        {editando ? (
          <FormularioFicha
            curso={curso}
            datos={datos}
            renovar={renovar}
            onOcupado={setOcupado}
            onCancelar={() => setEditando(false)}
            onExpirada={() => router.refresh()}
            onActualizarParcial={actualizar}
            onGuardado={(nuevo, mensaje) => {
              setEditando(false);
              mostrar('exito', mensaje);
              actualizar(nuevo);
              router.refresh();
            }}
          />
        ) : null}
      </Dialogo>

      <DialogoConfirmacion
        abierto={retirando}
        titulo="¿Retirar la ficha pública?"
        texto={<p>El curso dejará de mostrarse en el sitio web. Puedes volver a autorizarla después.</p>}
        confirmar="Retirar"
        peligro
        cargando={ocupado}
        error={errorRetiro}
        onConfirmar={() => void retirar()}
        onCerrar={() => setRetirando(false)}
      />
    </div>
  );
}
