import { Award, BookOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { BotonCorregirEstudiante } from '@/components/academico/acciones-estudiante';
import { BloqueFicha, CifraFicha } from '@/components/shared/ficha/bloque';
import { BotonesContacto } from '@/components/shared/ui/acciones-contacto';
import { Insignia } from '@/components/shared/ui/insignia';
import type { EstudianteDetalle } from '@/features/academico/tipos';
import { mensajeEstudiante } from '@/lib/panel/contacto';
import { esquemaEstudiante } from '@/lib/panel/esquemas';
import { fecha, numero } from '@/lib/panel/formato';

const TERMINO = 'text-xs font-medium uppercase tracking-wide text-panel-muted';

/** Marca de un dato que las reglas de hoy no aceptarían (suele ser un registro antiguo). No cambia nada por sí sola. */
function PorRevisar({ estudiante, dato, motivo }: { estudiante: EstudianteDetalle; dato: string; motivo: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Insignia color="ambar">Revisar</Insignia>
      <span className="text-sm text-panel-muted">{motivo}</span>
      <BotonCorregirEstudiante estudiante={estudiante} dato={dato} />
    </div>
  );
}

function Dato({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={TERMINO}>{termino}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-panel-text">{children}</dd>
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
    <div className="space-y-5">
      {vigentes !== undefined || certificadosVigentes !== null ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {vigentes !== undefined ? <CifraFicha icono={BookOpen} termino="Matrículas vigentes" valor={numero(vigentes)} /> : null}
          {certificadosVigentes !== null ? <CifraFicha icono={Award} termino="Certificados vigentes" valor={numero(certificadosVigentes)} /> : null}
        </div>
      ) : null}

      <BloqueFicha id="estudiante-contacto" titulo="Contacto">
        <dl className="grid gap-6 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className={TERMINO}>Correo</dt>
            <dd className="mt-1 space-y-2">
              <p className="break-words text-sm font-medium text-panel-text">{estudiante.email ?? '—'}</p>
              <BotonesContacto email={estudiante.email} asuntoCorreo="Horus Group · Contacto académico" />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className={TERMINO}>Teléfono</dt>
            <dd className="mt-1 space-y-2">
              <p className="break-words text-sm font-medium text-panel-text">{estudiante.telefono ?? '—'}</p>
              <BotonesContacto telefono={estudiante.telefono} mensajeWa={mensajeEstudiante({ nombre })} />
              {!telefonoValido ? <PorRevisar estudiante={estudiante} dato="el teléfono" motivo="Debe tener 9 dígitos y empezar en 9; así no se puede abrir WhatsApp." /> : null}
            </dd>
          </div>
        </dl>
      </BloqueFicha>

      <BloqueFicha id="estudiante-datos" titulo="Datos personales">
        <dl className="grid gap-6 sm:grid-cols-2">
          <Dato termino="Fecha de nacimiento">
            {fecha(estudiante.fecha_nacimiento)}
            {!nacimientoValido ? <PorRevisar estudiante={estudiante} dato="la fecha de nacimiento" motivo="Debe estar entre 1920 y 2010." /> : null}
          </Dato>
          <Dato termino="Dirección">{estudiante.direccion ?? '—'}</Dato>
        </dl>
      </BloqueFicha>

      <p className="text-xs text-panel-muted">
        Registrado el {fecha(estudiante.creado_en)} · Última actualización el {fecha(estudiante.actualizado_en)}
      </p>
    </div>
  );
}
