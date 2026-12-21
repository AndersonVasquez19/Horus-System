'use client';

import { BookPlus, Eye, FileText, Pencil, UserMinus, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import { MenuEntidad } from '@/features/academico/comun/menu-entidad';
import type { EstudianteDetalle, EstudianteResumen } from '@/features/academico/tipos';
import { rutas } from '@/lib/panel/rutas';
import { FormularioEstudiante } from './formulario-estudiante';

/** «Nuevo estudiante»: formulario en un diálogo; al guardar, abre la ficha del estudiante creado sobre el listado. */
export function BotonNuevoEstudiante() {
  const puede = usePuede('estudiantes.crear');
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!puede) return null;

  return (
    <>
      <Boton icono={<UserPlus aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Nuevo estudiante
      </Boton>
      <Dialogo abierto={abierto} lado="centro" ancho="xl" titulo="Registrar estudiante" descripcion="Los campos opcionales pueden completarse después." onCerrar={() => setAbierto(false)} bloqueado={ocupado}>
        <FormularioEstudiante
          onOcupado={setOcupado}
          onCancelar={() => setAbierto(false)}
          onGuardado={(estudiante, mensaje) => {
            setAbierto(false);
            mostrar('exito', mensaje);
            router.push(rutas.estudiantes.ficha(estudiante.id, window.location.search), { scroll: false });
          }}
        />
      </Dialogo>
    </>
  );
}

/** Edición en un diálogo. Al guardar se refresca lo que hay detrás (listado o ficha). */
export function DialogoEditarEstudiante({ estudiante, onCerrar }: { estudiante: EstudianteDetalle; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const [ocupado, setOcupado] = useState(false);

  return (
    <Dialogo abierto lado="centro" ancho="xl" titulo="Editar estudiante" descripcion={`${estudiante.nombres} ${estudiante.apellidos}`} onCerrar={onCerrar} bloqueado={ocupado}>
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

/** «Nueva matrícula» en la pestaña Matrículas de la ficha: abre el modal de matrícula con el estudiante ya elegido. */
export function BotonNuevaMatriculaEstudiante({ estudiante }: { estudiante: Pick<EstudianteDetalle, 'id' | 'estado' | 'eliminado'> }) {
  const puede = usePuede('matriculas.crear');
  if (!puede || estudiante.eliminado || estudiante.estado !== 'activo') return null;
  return (
    <Button asChild size="sm">
      <Link href={rutas.matriculas.nueva({ estudiante_id: estudiante.id })}>
        <BookPlus aria-hidden="true" /> Nueva matrícula
      </Link>
    </Button>
  );
}

/** «Editar» en la cabecera de la ficha: abre el mismo diálogo de edición del listado. */
export function BotonEditarEstudiante({ estudiante }: { estudiante: EstudianteDetalle }) {
  const puede = usePuede('estudiantes.editar');
  const [abierto, setAbierto] = useState(false);
  if (!puede || estudiante.eliminado) return null;
  return (
    <>
      <Boton variante="secundario" icono={<Pencil aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Editar
      </Boton>
      {abierto ? <DialogoEditarEstudiante estudiante={estudiante} onCerrar={() => setAbierto(false)} /> : null}
    </>
  );
}

/**
 * Menú ⋯ de una fila de Estudiantes: ver la ficha, editar, matricular, historial en PDF, copiar el DNI y eliminar o
 * restaurar. Cada ítem aparece solo con su permiso.
 */
export function MenuFilaEstudiante({ estudiante, hrefFicha }: { estudiante: EstudianteResumen; hrefFicha: string }) {
  const { mostrar } = useAvisos();
  const { descargar } = useOperacionPanel();
  const puedeEditar = usePuede('estudiantes.editar');
  const puedeEliminar = usePuede('estudiantes.eliminar');
  const puedeRestaurar = usePuede('estudiantes.restaurar');
  const puedeMatricular = usePuede('matriculas.crear');
  const puedeVerMatriculas = usePuede('matriculas.ver');
  const puedeExportarListas = usePuede('matriculas.exportar-listas');
  const puedeHistorial = puedeVerMatriculas && puedeExportarListas;

  async function bajarHistorial() {
    const r = await descargar(`academico/estudiantes/${estudiante.id}/historial/pdf`);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? 'Historial académico descargado en PDF.' : r.error.message);
  }

  const elementos: ElementoMenuFila[] = [
    { tipo: 'enlace', etiqueta: 'Ver ficha', href: hrefFicha, icono: Eye },
    ...(!estudiante.eliminado && estudiante.estado === 'activo' && puedeMatricular
      ? [{ tipo: 'enlace' as const, etiqueta: 'Matricular', href: rutas.matriculas.nueva({ estudiante_id: estudiante.id }), icono: BookPlus }]
      : []),
    ...(puedeHistorial ? [{ tipo: 'accion' as const, etiqueta: 'Historial académico (PDF)', icono: FileText, onClick: () => void bajarHistorial() }] : []),
    { tipo: 'copiar', etiqueta: 'Copiar DNI', valor: estudiante.dni, aviso: `DNI ${estudiante.dni} copiado.` },
  ];

  return (
    <MenuEntidad<EstudianteDetalle>
      etiqueta={`Más acciones para estudiante ${estudiante.dni}`}
      recurso={`academico/estudiantes/${estudiante.id}`}
      eliminado={estudiante.eliminado}
      elementos={elementos}
      edicion={puedeEditar ? (detalle, cerrar) => <DialogoEditarEstudiante estudiante={detalle} onCerrar={cerrar} /> : undefined}
      retiro={{
        verbo: 'Eliminar',
        icono: UserMinus,
        pregunta: `¿Eliminar para siempre a ${estudiante.nombres} ${estudiante.apellidos}?`,
        explicacion: (
          <p>
            Se borrarán sus datos y todo su historial: matrículas, pagos, comprobantes y certificados. Las cifras cobradas cambiarán y sus
            certificados dejarán de verificarse. No se puede deshacer. Si tiene matrículas vigentes, primero hay que anularlas. Si solo quieres
            que no se matricule, ponlo como «Inactivo».
          </p>
        ),
        preguntaRestaurar: '¿Restaurar al estudiante?',
        explicacionRestaurar: <p>Volverá a aparecer en los listados y podrá matricularse si su estado es «Activo».</p>,
        puedeRetirar: puedeEliminar,
        puedeRestaurar,
      }}
    />
  );
}
