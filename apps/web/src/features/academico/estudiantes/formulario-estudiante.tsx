'use client';

import { Loader2, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoSeleccion } from '@/components/shared/ui/campo';
import type { EstudianteDetalle, PersonaDni } from '@/features/academico/tipos';
import { errorDeCampo } from '@/lib/panel/cliente';
import { cuerpoEstudiante, esquemaEstudiante, esquemaEstudianteAlta, type DatosEstudiante } from '@/lib/panel/esquemas';
import { ETIQUETAS } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

interface FormularioEstudianteProps {
  /** Sin estudiante: registro. Con estudiante: edición. */
  estudiante?: EstudianteDetalle;
  onGuardado: (estudiante: EstudianteDetalle, mensaje: string) => void;
  onCancelar: () => void;
  onOcupado?: (ocupado: boolean) => void;
}

function inicial(estudiante?: EstudianteDetalle): DatosEstudiante {
  return {
    dni: estudiante?.dni ?? '',
    nombres: estudiante?.nombres ?? '',
    apellidos: estudiante?.apellidos ?? '',
    email: estudiante?.email ?? '',
    telefono: estudiante?.telefono ?? '',
    fecha_nacimiento: estudiante?.fecha_nacimiento ?? '',
    direccion: estudiante?.direccion ?? '',
    estado: estudiante?.estado ?? 'activo',
  };
}

const DNI_COMPLETO = /^\d{8}$/;

/**
 * Registro y edición de estudiantes. Las reglas (DNI de 8 dígitos y único, correo único, fecha no futura…) las
 * aplica Laravel con StoreEstudianteRequest / UpdateEstudianteRequest; el esquema de `lib/panel/esquemas.ts` solo
 * ayuda en el navegador y los errores del servidor se muestran campo a campo.
 */
export function FormularioEstudiante({ estudiante, onGuardado, onCancelar, onOcupado }: FormularioEstudianteProps) {
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const puedeCrear = usePuede('estudiantes.crear');
  const puedeEditar = usePuede('estudiantes.editar');
  // Laravel admite la consulta con `estudiantes.crear` o `estudiantes.editar` (corregir nombres al editar).
  const puedeConsultarDni = estudiante ? puedeEditar || puedeCrear : puedeCrear;
  const [consultandoDni, setConsultandoDni] = useState(false);
  const [errorDni, setErrorDni] = useState<string | null>(null);
  const [avisoDni, setAvisoDni] = useState<string | null>(null);
  const [registrado, setRegistrado] = useState<{ id: number; activo: boolean } | null>(null);
  const ultimoDniConsultado = useRef<string | null>(estudiante?.dni ?? null);

  const f = useFormularioPanel({
    esquema: estudiante ? esquemaEstudiante : esquemaEstudianteAlta,
    valores: inicial(estudiante),
    onOcupado,
    // Los opcionales vacíos viajan como null (los Form Requests los declaran `nullable`).
    enviar: (datos) => {
      const cuerpo = cuerpoEstudiante(datos);
      return estudiante
        ? ejecutar<{ message: string; data: EstudianteDetalle }>(`academico/estudiantes/${estudiante.id}`, 'PUT', cuerpo)
        : ejecutar<{ message: string; data: EstudianteDetalle }>('academico/estudiantes', 'POST', cuerpo);
    },
    onExito: (respuesta) => onGuardado(respuesta.data, respuesta.message),
  });

  const dniEscrito = f.form.watch('dni');
  const dniListo = DNI_COMPLETO.test(dniEscrito.trim());

  /**
   * Consulta el DNI. `automatica`: se lanzó sola al completar 8 dígitos; entonces no pisa nombres ya escritos ni muestra
   * el aviso de éxito (la lupa sigue forzando la carga).
   */
  async function consultarDni(automatica = false) {
    const dni = f.form.getValues('dni').trim();
    if (!DNI_COMPLETO.test(dni) || consultandoDni) return;
    ultimoDniConsultado.current = dni;
    setConsultandoDni(true);
    setErrorDni(null);
    setAvisoDni(null);
    setRegistrado(null);
    const resultado = await ejecutar<{ data: PersonaDni }>('academico/consultas/dni', 'POST', {
      dni,
      ...(estudiante && !automatica ? { forzar: true } : {}),
    });
    setConsultandoDni(false);
    if (f.form.getValues('dni').trim() !== dni) return; // se cambió el DNI mientras tanto
    if (!resultado.ok) {
      setErrorDni(errorDeCampo(resultado.error, 'dni') ?? resultado.error.message);
      return;
    }
    const persona = resultado.datos.data;
    const otro = persona.ya_registrado_como_estudiante && (!estudiante || estudiante.dni !== dni);
    if (otro) {
      // No se rellenan los nombres: el DNI es de otra ficha y no se debe duplicar.
      setAvisoDni('Este DNI ya pertenece a un estudiante registrado. Abre su ficha en lugar de registrarlo otra vez.');
      if (persona.estudiante_id) setRegistrado({ id: persona.estudiante_id, activo: persona.estudiante_activo === true });
      return;
    }
    const vacio = (campo: 'nombres' | 'apellidos') => f.form.getValues(campo).trim() === '';
    if (persona.nombres && (!automatica || vacio('nombres'))) f.form.setValue('nombres', persona.nombres, { shouldDirty: true, shouldValidate: true });
    if (persona.apellidos && (!automatica || vacio('apellidos'))) f.form.setValue('apellidos', persona.apellidos, { shouldDirty: true, shouldValidate: true });
    if (!automatica) mostrar('exito', 'Datos del DNI cargados correctamente.');
  }

  // Al completar los 8 dígitos se consulta sola (tras una breve pausa), una sola vez por DNI.
  useEffect(() => {
    const dni = dniEscrito.trim();
    if (!puedeConsultarDni || !DNI_COMPLETO.test(dni) || dni === '00000000' || dni === ultimoDniConsultado.current) return undefined;
    const temporizador = window.setTimeout(() => void consultarDni(true), 400);
    return () => window.clearTimeout(temporizador);
    // consultarDni lee el formulario en el momento; solo debe reaccionar al DNI escrito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dniEscrito, puedeConsultarDni]);

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      {f.hayErroresDeCampo ? <Alerta tipo="error">Revisa los campos marcados.</Alerta> : null}
      {errorDni ? <Alerta tipo="error">{errorDni}</Alerta> : null}
      {avisoDni ? (
        <Alerta tipo="aviso">
          {avisoDni}
          {registrado ? (
            <span className="mt-2 flex flex-wrap gap-3">
              <Link href={rutas.estudiantes.ficha(registrado.id)} onClick={onCancelar} className="font-semibold underline">Ver ficha</Link>
              {registrado.activo ? (
                <Link href={rutas.matriculas.nueva({ estudiante_id: registrado.id })} onClick={onCancelar} className="font-semibold underline">Matricularlo</Link>
              ) : null}
            </span>
          ) : null}
        </Alerta>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="DNI"
          required
          type="text"
          inputMode="numeric"
          filtro="digitos"
          pattern="\d{8}"
          maxLength={8}
          autoComplete="off"
          ayuda={puedeConsultarDni ? '8 dígitos. Trae los nombres reales de RENIEC: úsalo solo con el DNI de quien se registra.' : '8 dígitos'}
          {...f.registro('dni', { onChange: () => { setAvisoDni(null); setErrorDni(null); setRegistrado(null); } })}
          error={f.error('dni')}
          accesorio={
            puedeConsultarDni ? (
              <button
                type="button"
                onClick={() => void consultarDni()}
                disabled={f.guardando || consultandoDni || !dniListo}
                aria-label="Consultar DNI"
                title="Consultar DNI"
                className="inline-flex h-9 w-9 items-center justify-center rounded-control text-primary hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                {consultandoDni ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
              </button>
            ) : undefined
          }
        />
        {estudiante ? <CampoSeleccion etiqueta="Estado" {...f.registro('estado')} error={f.error('estado')} opciones={ETIQUETAS.estadoEstudiante} /> : null}
        <Campo etiqueta="Nombres" filtro="letras" {...f.registro('nombres')} error={f.error('nombres')} required maxLength={100} autoComplete="off" />
        <Campo etiqueta="Apellidos" filtro="letras" {...f.registro('apellidos')} error={f.error('apellidos')} required maxLength={100} autoComplete="off" />
        <Campo etiqueta="Correo (opcional)" type="email" inputMode="email" {...f.registro('email')} error={f.error('email')} maxLength={150} autoComplete="off" />
        <Campo
          etiqueta={estudiante ? 'Teléfono (opcional)' : 'Teléfono'}
          required={!estudiante}
          type="tel"
          inputMode="numeric"
          filtro="digitos"
          maxLength={9}
          ayuda="9 dígitos (celular peruano, inicia en 9)."
          {...f.registro('telefono')}
          error={f.error('telefono')}
          autoComplete="off"
        />
        <Campo
          etiqueta="Fecha de nacimiento (opcional)"
          type="date"
          min="1920-01-01"
          max="2010-12-31"
          ayuda="Máximo hasta el año 2010."
          {...f.registro('fecha_nacimiento')}
          error={f.error('fecha_nacimiento')}
        />
        <Campo etiqueta="Dirección (opcional)" {...f.registro('direccion')} error={f.error('direccion')} maxLength={255} autoComplete="off" />
      </div>

      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCancelar} disabled={f.guardando}>Cancelar</Boton>
        <Boton type="submit" cargando={f.guardando}>{estudiante ? 'Guardar cambios' : 'Registrar estudiante'}</Boton>
      </div>
    </form>
  );
}
