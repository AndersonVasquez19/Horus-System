'use client';

import { ArchiveRestore, BookPlus, FileText, Pencil, UserMinus, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { BotonAccionFila, EnlaceAccionFila } from '@/components/shared/ui/acciones-celda';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { IconoVer } from '@/components/shared/ficha/icono-ver';
import type { EstudianteDetalle, EstudianteResumen } from '@/features/academico/tipos';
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

/** Menú de acciones por fila en el listado de Estudiantes (ver ficha, editar, matricular, historial PDF, eliminar/restaurar). */
export function MenuFilaEstudiante({ estudiante, hrefFicha }: { estudiante: EstudianteResumen; hrefFicha: string }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, descargar } = useOperacionPanel();
  const puedeEditar = usePuede('estudiantes.editar');
  const puedeEliminar = usePuede('estudiantes.eliminar');
  const puedeRestaurar = usePuede('estudiantes.restaurar');
  const puedeMatricular = usePuede('matriculas.crear');
  const puedeVerMatriculas = usePuede('matriculas.ver');
  const puedeExportarListas = usePuede('matriculas.exportar-listas');

  const [detalleEdicion, setDetalleEdicion] = useState<EstudianteDetalle | null>(null);
  const [cargando, setCargando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);
  const [error, setError] = useState<string | null>(null);

  async function abrirEdicion() {
    setCargando(true);
    const resultado = await ejecutar<{ data: EstudianteDetalle }>(`academico/estudiantes/${estudiante.id}`, 'GET');
    setCargando(false);
    if (!resultado.ok) {
      mostrar('error', resultado.error.message);
      return;
    }
    setDetalleEdicion(resultado.datos.data);
  }

  async function bajarHistorialPdf() {
    setCargando(true);
    const r = await descargar(`academico/estudiantes/${estudiante.id}/historial/pdf`);
    setCargando(false);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? 'Historial académico descargado en PDF.' : r.error.message);
  }

  async function confirmar() {
    if (confirmacion === null) return;
    setOcupado(true);
    setError(null);
    const resultado =
      confirmacion === 'desactivar'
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

  return (
    <>
      <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
        <EnlaceAccionFila href={hrefFicha} etiqueta="Ver" nombre={`Ver al estudiante ${estudiante.dni}`} icono={<IconoVer />} tono="primario" sinDesplazar />
        {!estudiante.eliminado ? (
          <>
            {puedeEditar ? (
              <BotonAccionFila
                etiqueta={`Editar ${estudiante.dni}`}
                icono={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
                disabled={cargando}
                onClick={() => void abrirEdicion()}
              />
            ) : null}
            {estudiante.estado === 'activo' && puedeMatricular ? (
              <EnlaceAccionFila
                href={`/admin/academico/matriculas/nueva?estudiante_id=${estudiante.id}`}
                etiqueta={`Matricular a ${estudiante.dni}`}
                icono={<BookPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                soloIcono
              />
            ) : null}
          </>
        ) : puedeRestaurar ? (
          <BotonAccionFila
            etiqueta={`Restaurar ${estudiante.dni}`}
            icono={<ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />}
            tono="verde"
            soloIcono
            onClick={() => setConfirmacion('restaurar')}
          />
        ) : null}
        {puedeVerMatriculas && puedeExportarListas ? (
          <BotonAccionFila
            etiqueta={`Historial PDF de ${estudiante.dni}`}
            icono={<FileText className="h-3.5 w-3.5" aria-hidden="true" />}
            soloIcono
            disabled={cargando}
            onClick={() => void bajarHistorialPdf()}
          />
        ) : null}
        {!estudiante.eliminado && puedeEliminar ? (
          <BotonAccionFila
            etiqueta={`Eliminar ${estudiante.dni}`}
            icono={<UserMinus className="h-3.5 w-3.5" aria-hidden="true" />}
            tono="peligro"
            soloIcono
            onClick={() => setConfirmacion('desactivar')}
          />
        ) : null}
      </div>

      {detalleEdicion ? (
        <ModalEditarEstudiante estudiante={detalleEdicion} abierto onCerrar={() => setDetalleEdicion(null)} />
      ) : null}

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
