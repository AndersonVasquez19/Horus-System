'use client';

import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import type { CursoDetalle } from '@/features/academico/tipos';
import { esquemaCurso, type DatosCurso } from '@/lib/panel/esquemas';
import { ETIQUETAS } from '@/lib/panel/formato';

interface FormularioCursoProps {
  /** Sin curso: registro. Con curso: edición. */
  curso?: CursoDetalle;
  onGuardado: (curso: CursoDetalle, mensaje: string) => void;
  onCancelar: () => void;
  onOcupado?: (ocupado: boolean) => void;
}

function inicial(curso?: CursoDetalle): DatosCurso {
  return {
    codigo: curso?.codigo ?? '',
    nombre: curso?.nombre ?? '',
    descripcion: curso?.descripcion ?? '',
    categoria: (curso?.categoria as DatosCurso['categoria']) ?? 'tecnologia',
    duracion_horas: curso ? String(curso.duracion_horas) : '',
    precio: curso?.precio ?? '',
    modalidad: (curso?.modalidad as DatosCurso['modalidad']) ?? 'presencial',
    horario: curso?.horario ?? '',
    estado: (curso?.estado as DatosCurso['estado']) ?? 'activo',
  };
}

/**
 * Registro y edición de cursos. Las reglas (código único, límites numéricos, cupos no inferiores a las matrículas
 * activas…) las aplica Laravel con StoreCursoRequest / UpdateCursoRequest y GestionCursos; el esquema de
 * `lib/panel/esquemas.ts` solo ayuda en el navegador y los errores del servidor se muestran campo a campo. Los cupos
 * disponibles nunca se envían: los calcula el servidor.
 */
/** Un curso nuevo nace activo o inactivo: «Archivado» solo aparece al editar uno que ya lo está (la API lo rechaza al crear). */
/** «Híbrido» ya no se ofrece (las convocatorias nuevas no lo admiten): solo se conserva si el curso ya lo tiene. */
const MODALIDADES_NUEVAS = Object.fromEntries(Object.entries(ETIQUETAS.modalidad).filter(([valor]) => valor !== 'hibrido'));
const ESTADOS_ALTA = Object.fromEntries(Object.entries(ETIQUETAS.estadoCurso).filter(([valor]) => valor !== 'archivado'));

export function FormularioCurso({ curso, onGuardado, onCancelar, onOcupado }: FormularioCursoProps) {
  const { ejecutar } = useOperacionPanel();

  const f = useFormularioPanel({
    esquema: esquemaCurso,
    valores: inicial(curso),
    onOcupado,
    // El esquema ya recorta los textos: el cuerpo son los mismos campos de siempre, como cadenas.
    enviar: (datos) =>
      curso
        ? ejecutar<{ message: string; data: CursoDetalle }>(`academico/cursos/${curso.id}`, 'PUT', datos)
        : ejecutar<{ message: string; data: CursoDetalle }>('academico/cursos', 'POST', datos),
    onExito: (respuesta) => onGuardado(respuesta.data, respuesta.message),
  });

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      {f.hayErroresDeCampo ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Código" filtro="codigo" {...f.registro('codigo')} error={f.error('codigo')} required maxLength={20} autoComplete="off" />
        <CampoSeleccion etiqueta="Estado" {...f.registro('estado')} error={f.error('estado')} opciones={curso ? ETIQUETAS.estadoCurso : ESTADOS_ALTA} />
        <Campo etiqueta="Nombre" {...f.registro('nombre')} error={f.error('nombre')} required maxLength={150} autoComplete="off" className="sm:col-span-2" />
        <CampoArea etiqueta="Descripción" {...f.registro('descripcion')} error={f.error('descripcion')} required rows={4} minLength={10} maxLength={5000} className="sm:col-span-2" />
        <CampoSeleccion etiqueta="Categoría" {...f.registro('categoria')} error={f.error('categoria')} opciones={ETIQUETAS.categoria} />
        <CampoSeleccion etiqueta="Modalidad" {...f.registro('modalidad')} error={f.error('modalidad')} opciones={curso?.modalidad === 'hibrido' ? ETIQUETAS.modalidad : MODALIDADES_NUEVAS} />
        <Campo etiqueta="Duración (horas)" type="text" inputMode="numeric" filtro="digitos" maxLength={4} {...f.registro('duracion_horas')} error={f.error('duracion_horas')} required />
        <Campo etiqueta="Precio (S/)" type="text" inputMode="decimal" filtro="decimal" maxLength={12} {...f.registro('precio')} error={f.error('precio')} required />
        <Campo etiqueta="Horario" ayuda="Resumen para el listado y la web (p. ej. «Lun a vie, 6–8 pm»). El horario real de cada edición se define en su convocatoria." {...f.registro('horario')} error={f.error('horario')} required minLength={3} maxLength={100} autoComplete="off" className="sm:col-span-2" />
      </div>

      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCancelar} disabled={f.guardando}>Cancelar</Boton>
        <Boton type="submit" cargando={f.guardando}>{curso ? 'Guardar cambios' : 'Registrar curso'}</Boton>
      </div>
    </form>
  );
}
