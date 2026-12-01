'use client';

import { ArchiveRestore, FileText, MessageCircle, Pencil, UserMinus, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { MenuFila } from '@/components/shared/ui/menu-fila';
import type { EstudianteDetalle } from '@/features/academico/tipos';
import { mensajeEstudiante, urlWhatsApp } from '@/lib/panel/contacto';
import { rutaFichaEstudiante } from '@/lib/panel/ficha-estudiante';
import { FormularioEstudiante } from './formulario-estudiante';

/** Botón «Nuevo estudiante» del listado: abre el formulario en un diálogo y abre la ficha creada sobre el listado. */
export function BotonNuevoEstudiante() {
  const puede = usePuede('estudiantes.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Boton icono={<UserPlus className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nuevo estudiante
      </Boton>
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar estudiante" descripcion="Los campos opcionales pueden completarse después." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioEstudiante
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(estudiante, mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            router.push(rutaFichaEstudiante(estudiante.id, window.location.search), { scroll: false });
          }}
        />
      </Dialogo>
    </>
  );
}

type Confirmacion = 'desactivar' | 'restaurar' | null;

/** Formulario de edición en un diálogo. Al guardar, la ficha que hay detrás se actualiza. */
function ModalEditarEstudiante({ estudiante, abierto, onCerrar }: { estudiante: EstudianteDetalle; abierto: boolean; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [ocupado, setOcupado] = useState(false);

  return (
    <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Editar estudiante" descripcion={`${estudiante.nombres} ${estudiante.apellidos}`} onCerrar={onCerrar} bloqueado={ocupado}>
      <FormularioEstudiante
        estudiante={estudiante}
        onOcupado={setOcupado}
        onCancelar={onCerrar}
        onGuardado={(_, mensaje) => {
          onCerrar();
          mostrar('exito', mensaje);
          router.refresh();
        }}
      />
    </Dialogo>
  );
}

/** «Corregir» junto a un dato que hoy no se aceptaría: abre la edición. */
export function BotonCorregirEstudiante({ estudiante, dato }: { estudiante: EstudianteDetalle; dato: string }) {
  const puede = usePuede('estudiantes.editar');
  const [abierto, setAbierto] = useState(false);
  if (!puede || estudiante.eliminado) return null;

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-label={`Corregir ${dato}`} className="text-sm font-semibold text-academico-700 underline underline-offset-2">
        Corregir
      </button>
      <ModalEditarEstudiante estudiante={estudiante} abierto={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}

/**
 * Barra de la ficha del estudiante. A la izquierda lo del día a día (`children` y WhatsApp); a la derecha el historial y la
 * edición, con la eliminación apartada en «Más». Un estudiante eliminado solo se puede restaurar.
 */
export function AccionesEstudiante({ estudiante, children }: { estudiante: EstudianteDetalle; children?: ReactNode }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, descargar } = useOperacionPanel();
  const puedeEditar = usePuede('estudiantes.editar');
  const puedeEliminar = usePuede('estudiantes.eliminar');
  const puedeRestaurar = usePuede('estudiantes.restaurar');
  const puedeVerMatriculas = usePuede('matriculas.ver');
  const puedeExportarListas = usePuede('matriculas.exportar-listas');
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [error, setError] = useState<string | null>(null);

  async function confirmar() {
    if (confirmacion === null) return;
    setOcupado(true);
    setError(null);
    const resultado = confirmacion === 'desactivar'
      ? await ejecutar<{ message: string }>(`academico/estudiantes/${estudiante.id}`, 'DELETE')
      : await ejecutar<{ message: string }>(`academico/estudiantes/${estudiante.id}/restaurar`, 'POST');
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

  const nombre = `${estudiante.nombres} ${estudiante.apellidos}`;
  const whatsapp = urlWhatsApp(estudiante.telefono, mensajeEstudiante({ nombre }));
  const historialPdf = puedeVerMatriculas && puedeExportarListas ? (
    <Boton
      variante="secundario"
      icono={<FileText className="h-4 w-4" aria-hidden="true" />}
      cargando={descargandoPdf}
      onClick={async () => {
        if (descargandoPdf) return;
        setDescargandoPdf(true);
        const r = await descargar(`academico/estudiantes/${estudiante.id}/historial/pdf`);
        setDescargandoPdf(false);
        mostrar(r.ok ? 'exito' : 'error', r.ok ? 'Historial académico descargado en PDF.' : r.error.message);
      }}
    >
      Historial PDF
    </Boton>
  ) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {estudiante.eliminado ? (
          <>
            {puedeRestaurar ? (
              <Boton variante="secundario" icono={<ArchiveRestore className="h-4 w-4" aria-hidden="true" />} onClick={() => setConfirmacion('restaurar')}>
                Restaurar
              </Boton>
            ) : null}
            {historialPdf}
          </>
        ) : (
          <>
            {children}
            {whatsapp ? (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
              </a>
            ) : null}
            <div className="contents sm:ml-auto sm:flex sm:flex-wrap sm:items-center sm:gap-2">
              {historialPdf}
              {puedeEditar ? (
                <Boton variante="secundario" icono={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={() => setEditando(true)}>
                  Editar
                </Boton>
              ) : null}
              {puedeEliminar ? (
                <MenuFila
                  etiqueta="Más acciones del estudiante"
                  disparador={{ texto: 'Más' }}
                  elementos={[{ tipo: 'accion', etiqueta: 'Eliminar estudiante', icono: UserMinus, peligro: true, onClick: () => setConfirmacion('desactivar') }]}
                />
              ) : null}
            </div>
          </>
        )}
      </div>

      <ModalEditarEstudiante estudiante={estudiante} abierto={editando} onCerrar={() => setEditando(false)} />

      <DialogoConfirmacion
        abierto={confirmacion !== null}
        titulo={confirmacion === 'restaurar' ? '¿Restaurar al estudiante?' : '¿Eliminar al estudiante?'}
        texto={
          confirmacion === 'restaurar' ? (
            <p>Volverá a aparecer en los listados y podrá matricularse si su estado es «Activo».</p>
          ) : (
            <p>
              Dejará de aparecer en los listados y en las nuevas matrículas. Su historial se conserva y puede restaurarse. Si tiene
              matrículas vigentes, primero hay que anularlas.
            </p>
          )
        }
        confirmar={confirmacion === 'restaurar' ? 'Restaurar' : 'Eliminar'}
        peligro={confirmacion === 'desactivar'}
        cargando={ocupado}
        error={error}
        onConfirmar={confirmar}
        onCerrar={cerrarConfirmacion}
      />
    </>
  );
}
