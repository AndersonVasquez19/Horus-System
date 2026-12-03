'use client';

import { Globe, GlobeLock, Globe2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { Insignia } from '@/components/shared/ui/insignia';
import type { CursoDetalle, PublicacionCurso } from '@/features/academico/tipos';
import { fecha, hoyLima } from '@/lib/panel/formato';
import { vigenciaDe, type RespuestaPublicacion } from './ficha-publica/comun';
import { FormularioFicha } from './ficha-publica/formulario';
import { VistaFichaPublica } from './ficha-publica/vista';
import { BloqueFicha, VacioFicha } from '@/components/shared/ficha/bloque';

const suscribirVacio = () => () => {};

/**
 * Ficha pública del curso (pestaña «Publicación web»). Solo se gestiona con `cursos.publicar`. La revisión (ETag) llega
 * con cada lectura y se devuelve al escribir: si otra persona cambió la ficha, Laravel responde 412 y no se guarda nada.
 * La visibilidad real depende además de la vigencia y de que el curso siga activo (lo decide el catálogo público).
 */
export function PanelPublicacion({
  curso,
  publicacionInicial,
  prepararAlCargar = false,
}: {
  curso: CursoDetalle;
  publicacionInicial?: PublicacionCurso;
  prepararAlCargar?: boolean;
}) {
  const router = useRouter();
  const puede = usePuede('cursos.publicar');
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [estado, setEstado] = useState<{ tipo: 'cargando' } | { tipo: 'error'; texto: string } | { tipo: 'ok'; datos: PublicacionCurso }>(
    publicacionInicial ? { tipo: 'ok', datos: publicacionInicial } : { tipo: 'cargando' },
  );
  const [editando, setEditando] = useState(
    Boolean(prepararAlCargar && publicacionInicial && publicacionInicial.ficha === null && publicacionInicial.publicable),
  );
  const [retirando, setRetirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [errorRetiro, setErrorRetiro] = useState<string | null>(null);

  // Cada cambio de `lectura` vuelve a pedir la ficha (reintento o revisión caducada).
  const [lectura, setLectura] = useState(0);
  const hoy = useSyncExternalStore(suscribirVacio, hoyLima, () => null);
  const cargar = useCallback(() => setLectura((n) => n + 1), []);

  const preparada = useRef(editando);

  useEffect(() => {
    if (!puede || (publicacionInicial && lectura === 0)) return;
    let vigente = true;
    void ejecutar<{ data: PublicacionCurso }>(`academico/cursos/${curso.id}/publicacion`).then((resultado) => {
      if (!vigente) return;
      setEstado(resultado.ok ? { tipo: 'ok', datos: resultado.datos.data } : { tipo: 'error', texto: resultado.error.message });
      if (resultado.ok && prepararAlCargar && !preparada.current && resultado.datos.data.ficha === null && resultado.datos.data.publicable) {
        preparada.current = true;
        setEditando(true);
      }
    });
    return () => {
      vigente = false;
    };
  }, [puede, curso.id, curso.actualizado_en, ejecutar, lectura, prepararAlCargar, publicacionInicial]);

  const TITULO = 'Ficha pública';
  const DESCRIPCION = 'Lo que se muestra en el sitio web. Solo cambia cuando autorizas y publicas.';

  if (!puede) {
    return (
      <BloqueFicha id="titulo-ficha" titulo={TITULO} descripcion={DESCRIPCION}>
        <p className="text-sm text-panel-muted">Tu rol no tiene permiso para ver ni editar la publicación editorial de este curso.</p>
      </BloqueFicha>
    );
  }

  async function retirar(revision: string) {
    setOcupado(true);
    setErrorRetiro(null);
    const resultado = await ejecutar<RespuestaPublicacion>(`academico/cursos/${curso.id}/publicacion/retirar`, 'POST', { _revision: revision });
    setOcupado(false);
    if (!resultado.ok) {
      setErrorRetiro(resultado.error.message);
      if (resultado.estado === 412) cargar();
      return;
    }
    setRetirando(false);
    mostrar('exito', resultado.datos.message ?? 'La ficha dejó de estar publicada.');
    setEstado({ tipo: 'ok', datos: resultado.datos.data });
    router.refresh();
  }

  const datos = estado.tipo === 'ok' ? estado.datos : null;
  const ficha = datos?.ficha ?? null;
  const vigencia = ficha?.publicada && hoy ? vigenciaDe(ficha, hoy) : null;
  const botonAutorizar = datos ? (
    <Boton icono={<Globe className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditando(true)} disabled={!datos.publicable}>
      {ficha ? 'Editar y publicar' : 'Autorizar ficha'}
    </Boton>
  ) : null;

  return (
    <div className="space-y-5">
      <BloqueFicha
        id="titulo-ficha"
        titulo={TITULO}
        descripcion={DESCRIPCION}
        insignia={ficha ? <Insignia color={ficha.publicada ? 'verde' : 'gris'}>{ficha.publicada ? 'Autorizada' : 'Retirada'}</Insignia> : null}
        acciones={
          ficha ? (
            <>
              {ficha.publicada ? (
                <Boton variante="secundario" icono={<GlobeLock className="h-4 w-4" aria-hidden="true" />} onClick={() => { setErrorRetiro(null); setRetirando(true); }}>
                  Retirar
                </Boton>
              ) : null}
              {botonAutorizar}
            </>
          ) : null
        }
      >
        {estado.tipo === 'cargando' ? <p className="py-6 text-center text-sm text-panel-muted" aria-busy="true">Cargando la ficha…</p> : null}
        {estado.tipo === 'error' ? (
          <Alerta tipo="error">
            {estado.texto}{' '}
            <button type="button" onClick={() => { setEstado({ tipo: 'cargando' }); cargar(); }} className="font-semibold underline">Reintentar</button>
          </Alerta>
        ) : null}

        {datos && !datos.publicable ? (
          <Alerta tipo="aviso">
            {curso.eliminado ? 'El curso está archivado.' : 'El curso no está activo.'} Solo se puede publicar un curso activo y no archivado.
          </Alerta>
        ) : null}

        {vigencia === 'programada' && ficha && hoy ? (
          <Alerta tipo="aviso">
            <strong>Publicación programada:</strong> se mostrará desde el {fecha(ficha.vigente_desde)}. Para mostrarla hoy, cambia «Vigente desde» a {fecha(hoy)} y vuelve a publicar.
          </Alerta>
        ) : null}
        {vigencia === 'vencida' && ficha ? (
          <Alerta tipo="aviso">
            <strong>Publicación vencida:</strong> dejó de mostrarse después del {fecha(ficha.vigente_hasta)}. Actualiza la vigencia y vuelve a publicar para mostrarla de nuevo.
          </Alerta>
        ) : null}
        {vigencia === 'vigente' && ficha ? (
          <p className="text-sm text-panel-muted">Visible en la web hasta el {fecha(ficha.vigente_hasta)}, mientras el curso siga activo.</p>
        ) : null}

        {datos && ficha === null ? (
          <VacioFicha
            icono={<Globe2 className="h-6 w-6" aria-hidden="true" />}
            titulo="Este curso todavía no tiene ficha pública"
            texto="Al autorizarla, el formulario se llena con el nombre, la descripción, la modalidad, la duración y el horario del curso."
            accion={botonAutorizar}
          />
        ) : null}
      </BloqueFicha>

      {ficha ? <VistaFichaPublica ficha={ficha} hoy={hoy} /> : null}

      {datos ? (
        <>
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
                onOcupado={setOcupado}
                onCancelar={() => setEditando(false)}
                onExpirada={cargar}
                onActualizarParcial={(nuevo) => setEstado({ tipo: 'ok', datos: nuevo })}
                onGuardado={(nuevo, mensaje) => {
                  setEditando(false);
                  mostrar('exito', mensaje);
                  setEstado({ tipo: 'ok', datos: nuevo });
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
            onConfirmar={() => void retirar(datos.revision)}
            onCerrar={() => setRetirando(false)}
          />
        </>
      ) : null}
    </div>
  );
}
