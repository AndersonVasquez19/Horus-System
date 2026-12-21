'use client';

import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import {
  ArchiveRestore,
  Ban,
  Download,
  Award,
  Banknote,
  Eye,
  FileText,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { esTextoSeguro } from '@/lib/panel/validacion';
import { BotonCopiarDato } from '@/components/panel/celdas-contacto';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Button } from '@/components/ui/button';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { MatriculaDetalle } from '@/features/academico/tipos';
import { urlMailto, urlWhatsApp } from '@/lib/panel/contacto';
import { useEmisionCertificado } from '@/features/academico/certificados/emision';
import { ModalEditarMatricula, ModalNuevaMatricula } from './modal';
import { rutas } from '@/lib/panel/rutas';


/**
 * Acciones de cabecera del listado: exportación CSV y «Nueva matrícula» (abre modal centrado amplio).
 * Si se llega desde un acceso externo redirigido (`?nueva=1&estudiante_id=...&curso_id=...`), abre el modal
 * automáticamente con la preselección y limpia la URL al cerrarlo.
 */
export function AccionesListadoMatriculas({
  filtros,
  abrirNuevaInicial = false,
  estudianteInicialId = null,
  cursoInicialId = null,
  convocatoriaInicial = null,
}: {
  filtros: string;
  abrirNuevaInicial?: boolean;
  estudianteInicialId?: string | null;
  cursoInicialId?: string | null;
  convocatoriaInicial?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const puedeCrear = usePuede('matriculas.crear');
  const puedeExportar = usePuede('matriculas.exportar');
  const { descargar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [exportando, setExportando] = useState(false);
  const [modalNueva, setModalNueva] = useState(abrirNuevaInicial);
  const abiertoPorUrl = puedeCrear && searchParams.get('nueva') === '1';
  const modalAbierto = modalNueva || abiertoPorUrl;

  const cerrarModalNueva = useCallback(() => {
    setModalNueva(false);
    if (searchParams.has('nueva') || searchParams.has('estudiante_id') || searchParams.has('pre_curso_id') || searchParams.has('pre_convocatoria')) {
      const qs = new URLSearchParams(searchParams.toString());
      qs.delete('nueva');
      qs.delete('estudiante_id');
      qs.delete('pre_curso_id');
      qs.delete('pre_convocatoria');
      const destino = qs.toString() ? `${pathname}?${qs.toString()}` : pathname;
      router.replace(destino, { scroll: false });
    }
  }, [pathname, router, searchParams]);

  async function exportar() {
    setExportando(true);
    const resultado = await descargar(`academico/matriculas/exportar${filtros}`);
    setExportando(false);
    if (resultado.ok) mostrar('exito', 'Exportación generada con los filtros aplicados.');
    else mostrar('error', resultado.error.message);
  }

  return (
    <>
      {puedeExportar ? (
        <Boton variante="secundario" icono={<Download className="h-4 w-4" aria-hidden="true" />} cargando={exportando} onClick={exportar}>
          Exportar Excel
        </Boton>
      ) : null}
      {puedeCrear ? (
        <Boton icono={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setModalNueva(true)}>
          Nueva matrícula
        </Boton>
      ) : null}
      {puedeCrear ? (
        <ModalNuevaMatricula
          abierto={modalAbierto}
          onCerrar={cerrarModalNueva}
          estudianteInicialId={searchParams.get('estudiante_id') ?? estudianteInicialId}
          cursoInicialId={searchParams.get('pre_curso_id') ?? cursoInicialId}
          convocatoriaInicial={searchParams.get('pre_convocatoria') ?? convocatoriaInicial}
        />
      ) : null}
    </>
  );
}

/** Botón CTA del estado vacío del listado: abre el mismo modal centrado de nueva matrícula. */
export function BotonNuevaMatriculaVacio() {
  const puedeCrear = usePuede('matriculas.crear');
  const [abierto, setAbierto] = useState(false);

  if (!puedeCrear) return null;

  return (
    <>
      <Boton icono={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Registrar primera matrícula
      </Boton>
      <ModalNuevaMatricula abierto={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}

/** Botón de 1 clic para regularizar matrículas antiguas sin obligación de cobro. */
export function BotonGenerarCobro({ matriculaId }: { matriculaId: number }) {
  const router = useRouter();
  const puedeRegistrar = usePuede('pagos.registrar');
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [cargando, setCargando] = useState(false);

  if (!puedeRegistrar) return <span className="text-xs text-muted-foreground">Sin obligación</span>;

  async function generar() {
    setCargando(true);
    const r = await ejecutar<{ message?: string }>(`academico/matriculas/${matriculaId}/obligacion/generar`, 'POST');
    setCargando(false);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', r.datos?.message || 'Cobro generado. Ya puedes registrar sus pagos.');
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={generar}
      disabled={cargando}
      className="inline-flex items-center gap-1 rounded-control border border-border-strong bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-accent disabled:opacity-50 cursor-pointer"
    >
      <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
      {cargando ? 'Generando…' : 'Generar cobro'}
    </button>
  );
}

export type Operacion = 'anular' | 'eliminar' | 'restaurar';

const TEXTOS: Record<Operacion, { titulo: string; texto: string; confirmar: string; peligro: boolean }> = {
  anular: {
    titulo: 'Anular matrícula',
    texto: 'La matrícula pasará a «Anulada»: sigue en el historial, su cupo queda libre y su certificado, si lo tiene, se anula.',
    confirmar: 'Anular matrícula',
    peligro: true,
  },
  eliminar: {
    titulo: 'Eliminar matrícula',
    texto: 'Dejará de aparecer en los listados y, si estaba vigente, liberará su cupo. Si tiene certificado, quedará anulado. Podrás restaurarla desde «Eliminadas». Indica el motivo (obligatorio).',
    confirmar: 'Eliminar matrícula',
    peligro: true,
  },
  restaurar: {
    titulo: '¿Restaurar la matrícula?',
    texto: 'Si no está anulada volverá a ocupar un cupo; se comprueban de nuevo el cupo, los duplicados y que estudiante y curso sigan activos.',
    confirmar: 'Restaurar',
    peligro: false,
  },
};

/**
 * Diálogo de anulación (motivo opcional), eliminación (motivo obligatorio) o restauración de una matrícula.
 * Compartido entre el menú del listado y la ficha de detalle.
 */
export function OperacionMatricula({
  matriculaId,
  estudiante = null,
  operacion,
  onCerrar,
}: {
  matriculaId: number;
  /** Nombre del estudiante, para que el título diga qué registro se va a tocar. */
  estudiante?: string | null;
  operacion: Operacion | null;
  onCerrar: () => void;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cerrar = () => {
    setMotivo('');
    setError(null);
    onCerrar();
  };

  async function confirmarConMotivo(evento?: FormEvent<HTMLFormElement>) {
    evento?.preventDefault();
    if (operacion === null) return;
    if (operacion === 'eliminar') {
      const limpio = motivo.trim();
      if (limpio.length < 3 || limpio.length > 200) {
        setError('Indica un motivo de entre 3 y 200 caracteres.');
        return;
      }
      if (!esTextoSeguro(limpio)) {
        setError('El motivo contiene caracteres no permitidos.');
        return;
      }
    }
    setOcupado(true);
    setError(null);
    const cuerpo = operacion === 'eliminar' ? { motivo: motivo.trim() } : undefined;
    const resultado = operacion === 'eliminar'
      ? await ejecutar<{ message: string }>(`academico/matriculas/${matriculaId}`, 'DELETE', cuerpo)
      : await ejecutar<{ message: string }>(`academico/matriculas/${matriculaId}/${operacion}`, 'POST', cuerpo);
    setOcupado(false);

    if (!resultado.ok) {
      const detalle = Object.values(resultado.error.errors ?? {})[0]?.[0];
      setError(detalle ?? resultado.error.message);
      return;
    }
    cerrar();
    mostrar('exito', resultado.datos.message);
    router.refresh();
  }

  const textos = operacion ? TEXTOS[operacion] : null;
  const registro = `la matrícula #${matriculaId}${estudiante ? ` de ${estudiante}` : ''}`;
  const titulo = operacion === 'anular' ? `¿Anular ${registro}?` : operacion === 'eliminar' ? `¿Eliminar ${registro}?` : (textos?.titulo ?? '');

  return (
    <>
      <Dialogo
        abierto={operacion === 'anular' || operacion === 'eliminar'}
        titulo={titulo}
        descripcion={textos?.texto}
        ancho="sm"
        bloqueado={ocupado}
        onCerrar={cerrar}
      >
        <form onSubmit={confirmarConMotivo} noValidate className="space-y-4">
          {operacion === 'eliminar' ? (
            <CampoArea
              etiqueta="Motivo"
              rows={3}
              minLength={3}
              maxLength={200}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Describe el motivo (entre 3 y 200 caracteres)"
              required
            />
          ) : null}
          {error ? <p role="alert" className="rounded-control border border-danger-border bg-danger-bg p-3 text-sm text-danger-fg">{error}</p> : null}
          <div className="pie-acciones">
            <Boton variante="secundario" onClick={cerrar} disabled={ocupado}>Cancelar</Boton>
            <Boton type="submit" variante="peligro" cargando={ocupado}>{textos?.confirmar ?? 'Confirmar'}</Boton>
          </div>
        </form>
      </Dialogo>

      <DialogoConfirmacion
        abierto={operacion === 'restaurar'}
        titulo={textos?.titulo ?? ''}
        texto={<p>{`Matrícula #${matriculaId}. ${textos?.texto ?? ''}`}</p>}
        confirmar={textos?.confirmar ?? ''}
        peligro={false}
        cargando={ocupado}
        error={error}
        onConfirmar={() => void confirmarConMotivo()}
        onCerrar={cerrar}
      />
    </>
  );
}

/** Descarga la constancia de una matrícula (la usan la fila del listado y la ficha). */
function useConstancia(matriculaId: number) {
  const { mostrar } = useAvisos();
  const { descargar } = useOperacionPanel();
  const [descargando, setDescargando] = useState(false);

  async function descargarConstancia() {
    setDescargando(true);
    const resultado = await descargar(`academico/matriculas/${matriculaId}/constancia`, 'GET');
    setDescargando(false);
    if (resultado.ok) mostrar('exito', 'Constancia descargada en PDF.');
    else mostrar('error', resultado.error.message);
  }

  return { descargando, descargarConstancia };
}

/**
 * Menú ⋯ de una fila del listado de matrículas. El nombre del estudiante ya enlaza a la ficha, así que el menú solo
 * lleva acciones: editar y constancia; anular y eliminar al final, apartadas. Cada acción depende del permiso (ayuda
 * visual: Laravel vuelve a comprobarlo) y del estado de la fila.
 */
export function MenuFilaMatricula({
  matricula,
}: {
  matricula: { id: number; estado: string; eliminado: boolean; estado_cobro?: string; estudiante?: { nombre: string } | null };
}) {
  const puedeVer = usePuede('matriculas.ver');
  const puedeEditar = usePuede('matriculas.editar');
  const puedeAnular = usePuede('matriculas.anular');
  const puedeEliminar = usePuede('matriculas.eliminar');
  const puedeRestaurar = usePuede('matriculas.restaurar');
  const [operacion, setOperacion] = useState<Operacion | null>(null);
  const puedeCobrar = usePuede('pagos.registrar');
  const emision = useEmisionCertificado(matricula.id);
  const [editando, setEditando] = useState(false);
  const { descargando, descargarConstancia } = useConstancia(matricula.id);
  const vigente = !matricula.eliminado;

  const elementos: ElementoMenuFila[] = [];
  // Los pagos viven en la ficha: se llega a ella desde aquí y desde el nombre del estudiante.
  if (puedeVer) elementos.push({ tipo: 'enlace', etiqueta: 'Ver ficha y pagos', href: rutas.matriculas.detalle(matricula.id), icono: Eye });
  // El pago se registra en la ficha (necesita la obligación y el comprobante): el enlace baja directo a esa sección.
  if (vigente && puedeCobrar && matricula.estado !== 'anulada' && matricula.estado_cobro !== 'pagada') {
    elementos.push({ tipo: 'enlace', etiqueta: 'Registrar pago', href: `${rutas.matriculas.detalle(matricula.id)}#titulo-pagos`, icono: Banknote });
  }
  if (vigente && emision.puede && matricula.estado !== 'anulada') {
    elementos.push({ tipo: 'accion', etiqueta: 'Emitir certificado', icono: Award, onClick: () => void emision.revisar() });
  }
  if (vigente && puedeEditar) elementos.push({ tipo: 'accion', etiqueta: 'Editar matrícula', icono: Pencil, onClick: () => setEditando(true) });
  if (puedeVer) elementos.push({ tipo: 'accion', etiqueta: 'Descargar constancia PDF', icono: FileText, onClick: () => void descargarConstancia() });
  if (matricula.eliminado && puedeRestaurar) elementos.push({ tipo: 'accion', etiqueta: 'Restaurar matrícula', icono: ArchiveRestore, onClick: () => setOperacion('restaurar') });
  if (vigente && puedeAnular && matricula.estado !== 'anulada') {
    elementos.push({ tipo: 'accion', etiqueta: 'Anular matrícula', icono: Ban, peligro: true, onClick: () => setOperacion('anular') });
  }
  if (vigente && puedeEliminar) elementos.push({ tipo: 'accion', etiqueta: 'Eliminar matrícula', icono: Trash2, peligro: true, onClick: () => setOperacion('eliminar') });

  return (
    <>
      <MenuFila etiqueta={`Más acciones para matrícula #${matricula.id}`} elementos={elementos} cargando={descargando || emision.revisando} />
      {emision.dialogos}
      {vigente && puedeEditar ? <ModalEditarMatricula abierto={editando} matriculaId={matricula.id} onCerrar={() => setEditando(false)} /> : null}
      <OperacionMatricula matriculaId={matricula.id} estudiante={matricula.estudiante?.nombre ?? null} operacion={operacion} onCerrar={() => setOperacion(null)} />
    </>
  );
}

/**
 * Bloque de estudiante y canales de comunicación de la ficha de matrícula.
 * Evita duplicar WhatsApp en cabecera y presenta acciones uniformes (h-8/h-9) sin saturar el `<dl>`.
 */
export function TarjetaContactoMatricula({
  estudiante,
  mensajeWa,
  asuntoCorreo,
  cuerpoCorreo,
}: {
  estudiante: MatriculaDetalle['estudiante'];
  mensajeWa: string;
  asuntoCorreo: string;
  cuerpoCorreo: string;
}) {
  const hrefWa = urlWhatsApp(estudiante?.telefono, mensajeWa);
  const hrefMail = urlMailto(estudiante?.email, asuntoCorreo, cuerpoCorreo);

  return (
    <div className="space-y-4">
      {estudiante ? (
        <div className="space-y-3">
          <div>
            <Link
              href={rutas.estudiantes.detalle(estudiante.id)}
              className="text-base font-semibold text-foreground hover:text-primary hover:underline"
            >
              {estudiante.nombre}
            </Link>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="font-panel-mono text-xs text-muted-foreground">DNI {estudiante.dni}</span>
              <BotonCopiarDato valor={estudiante.dni} etiqueta={`Copiar DNI ${estudiante.dni}`} />
            </div>
          </div>

          <div className="divide-y divide-border rounded-control border border-border bg-muted/40">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <Phone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {estudiante.telefono ? (
                  <span className="font-panel-mono text-xs font-medium text-foreground">{estudiante.telefono}</span>
                ) : (
                  <span className="text-xs text-muted-foreground">Sin teléfono</span>
                )}
              </div>
              {estudiante.telefono ? (
                <div className="flex items-center gap-1.5">
                  {hrefWa ? (
                    <Button variant="outline" size="sm" asChild className="border-success-border bg-success-bg text-success-fg hover:bg-success-border/50 hover:text-success-fg">
                      <a href={hrefWa} target="_blank" rel="noopener noreferrer">
                        <MessageCircle aria-hidden="true" />
                        WhatsApp
                      </a>
                    </Button>
                  ) : null}
                  <BotonCopiarDato valor={estudiante.telefono} etiqueta={`Copiar teléfono ${estudiante.telefono}`} />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {estudiante.email ? (
                  <span className="truncate text-xs font-medium text-foreground" title={estudiante.email}>
                    {estudiante.email}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">Sin correo</span>
                )}
              </div>
              {estudiante.email ? (
                <div className="flex items-center gap-1.5">
                  {hrefMail ? (
                    <Button variant="outline" size="sm" asChild>
                      <a href={hrefMail}>
                        <Mail aria-hidden="true" />
                        Correo
                      </a>
                    </Button>
                  ) : null}
                  <BotonCopiarDato valor={estudiante.email} etiqueta={`Copiar correo ${estudiante.email}`} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Estudiante no disponible.</p>
      )}
    </div>
  );
}

/**
 * Acciones de cabecera de la ficha de matrícula, ordenadas por prioridad operativa:
 *  Constancia PDF → Emitir certificado (si aplica) → Editar/Restaurar (primario) → Más acciones ▾.
 */
export function AccionesMatricula({
  matricula,
  abrirEditarInicial = false,
  accionCertificado,
}: {
  matricula: MatriculaDetalle;
  abrirEditarInicial?: boolean;
  accionCertificado?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const puedeVer = usePuede('matriculas.ver');
  const puedeEditar = usePuede('matriculas.editar');
  const puedeAnular = usePuede('matriculas.anular');
  const puedeEliminar = usePuede('matriculas.eliminar');
  const puedeRestaurar = usePuede('matriculas.restaurar');
  const [operacion, setOperacion] = useState<Operacion | null>(null);
  const [editando, setEditando] = useState(abrirEditarInicial && !matricula.eliminado);
  const { descargando: descargandoConstancia, descargarConstancia } = useConstancia(matricula.id);
  const editarPorUrl = !matricula.eliminado && puedeEditar && searchParams.get('editar') === '1';
  const modalEdicionAbierto = editando || editarPorUrl;

  const cerrarEdicion = useCallback(() => {
    setEditando(false);
    if (searchParams.has('editar')) {
      const qs = new URLSearchParams(searchParams.toString());
      qs.delete('editar');
      const destino = qs.toString() ? `${pathname}?${qs.toString()}` : pathname;
      router.replace(destino, { scroll: false });
    }
  }, [pathname, router, searchParams]);

  const masAcciones: ElementoMenuFila[] = [];
  if (!matricula.eliminado && puedeAnular && matricula.estado !== 'anulada') {
    masAcciones.push({ tipo: 'accion', etiqueta: 'Anular matrícula', icono: Ban, peligro: true, onClick: () => setOperacion('anular') });
  }
  if (!matricula.eliminado && puedeEliminar) {
    masAcciones.push({ tipo: 'accion', etiqueta: 'Eliminar matrícula', icono: Trash2, peligro: true, onClick: () => setOperacion('eliminar') });
  }

  return (
    <>
      {puedeVer ? (
        <Boton
          variante="secundario"
          icono={<FileText className="h-4 w-4" aria-hidden="true" />}
          cargando={descargandoConstancia}
          onClick={descargarConstancia}
        >
          Constancia PDF
        </Boton>
      ) : null}

      {accionCertificado}

      {matricula.eliminado ? (
        puedeRestaurar ? (
          <Boton variante="primario" icono={<ArchiveRestore className="h-4 w-4" aria-hidden="true" />} onClick={() => setOperacion('restaurar')}>
            Restaurar
          </Boton>
        ) : null
      ) : puedeEditar ? (
        <Boton variante="primario" icono={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditando(true)}>
          Editar
        </Boton>
      ) : null}

      <MenuFila etiqueta="Más acciones de la matrícula" disparador={{ texto: 'Más acciones' }} elementos={masAcciones} />

      {!matricula.eliminado && puedeEditar ? (
        <ModalEditarMatricula abierto={modalEdicionAbierto} matriculaId={matricula.id} matriculaInicial={matricula} onCerrar={cerrarEdicion} />
      ) : null}

      <OperacionMatricula matriculaId={matricula.id} estudiante={matricula.estudiante?.nombre ?? null} operacion={operacion} onCerrar={() => setOperacion(null)} />
    </>
  );
}
