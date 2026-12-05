import type { ReactNode } from 'react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { ListaDatos, Seccion } from '@/components/panel/seccion';
import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import { BotonesContacto } from '@/components/panel/botones-contacto';
import type { EstudianteDetalle } from '@/features/academico/tipos';
import { mensajeEstudiante } from '@/lib/panel/contacto';
import { esquemaEstudiante } from '@/lib/panel/esquemas';
import { fecha, numero } from '@/lib/panel/formato';

/** Marca de un dato que las reglas de hoy no aceptarían (suele ser un registro antiguo). Solo lectura. */
function PorRevisar({ motivo }: { motivo: string }) {
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-2 font-normal">
      <EtiquetaTono tono="aviso" texto="Revisar" />
      <span className="text-muted-foreground">{motivo} Edítalo desde el listado de Estudiantes.</span>
    </span>
  );
}

function ConContacto({ valor, children }: { valor: string | null; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p>{valor ?? '—'}</p>
      {children}
    </div>
  );
}

/** Pestaña «Resumen»: las cifras del estudiante, cómo contactarlo y sus datos personales. */
export function ResumenEstudiante({ estudiante, certificadosVigentes }: { estudiante: EstudianteDetalle; certificadosVigentes: number | null }) {
  const nombre = `${estudiante.nombres} ${estudiante.apellidos}`;
  const vigentes = estudiante.matriculas?.filter((m) => m.estado !== 'anulada').length;
  // Las mismas reglas del formulario (y de Laravel).
  const telefonoValido = esquemaEstudiante.shape.telefono.safeParse(estudiante.telefono ?? '').success;
  const nacimientoValido = esquemaEstudiante.shape.fecha_nacimiento.safeParse(estudiante.fecha_nacimiento ?? '').success;

  return (
    <div className="space-y-4">
      {vigentes !== undefined || certificadosVigentes !== null ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {vigentes !== undefined ? <TarjetaKpi etiqueta="Matrículas vigentes" valor={numero(vigentes)} /> : null}
          {certificadosVigentes !== null ? <TarjetaKpi etiqueta="Certificados vigentes" valor={numero(certificadosVigentes)} /> : null}
        </div>
      ) : null}

      <Seccion id="estudiante-contacto" titulo="Contacto">
        <ListaDatos
          filas={[
            ['Correo', <ConContacto key="correo" valor={estudiante.email}><BotonesContacto email={estudiante.email} asuntoCorreo="Horus Group · Contacto académico" /></ConContacto>],
            [
              'Teléfono',
              <ConContacto key="telefono" valor={estudiante.telefono}>
                <BotonesContacto telefono={estudiante.telefono} mensajeWa={mensajeEstudiante({ nombre })} />
                {!telefonoValido ? <PorRevisar motivo="Debe tener 9 dígitos y empezar en 9; así no se puede abrir WhatsApp." /> : null}
              </ConContacto>,
            ],
          ]}
        />
      </Seccion>

      <Seccion id="estudiante-datos" titulo="Datos personales">
        <ListaDatos
          filas={[
            [
              'Fecha de nacimiento',
              <>
                <span className="tabular">{fecha(estudiante.fecha_nacimiento)}</span>
                {!nacimientoValido ? <PorRevisar motivo="Debe estar entre 1920 y 2010." /> : null}
              </>,
            ],
            ['Dirección', estudiante.direccion ?? '—'],
          ]}
        />
      </Seccion>

      <p className="text-xs text-muted-foreground">
        Registrado el {fecha(estudiante.creado_en)} · Última actualización el {fecha(estudiante.actualizado_en)}
      </p>
    </div>
  );
}
