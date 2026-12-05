import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido, EstadoVacio } from '@/components/panel/estados-vista';
import { Skeleton } from '@/components/ui/skeleton';
import type { ResumenAcademico } from '@/features/academico/tipos';
import { AccionPrincipalTablero } from '@/features/tablero/accion-principal';
import { CuotasVencidas, MatriculasPorMes, UltimasMatriculas } from '@/features/tablero/actividad';
import { IndicadoresTablero } from '@/features/tablero/indicadores';
import { PendientesTablero } from '@/features/tablero/pendientes';
import { TableroCupos } from '@/features/tablero/tablero-cupos';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Inicio · Gestión académica' };

export default function TableroPage() {
  return (
    <div className="space-y-6">
      <CabeceraPagina titulo="Inicio" descripcion="Cómo va el mes y lo que requiere atención hoy." acciones={<AccionPrincipalTablero />} />
      <Suspense fallback={<EsqueletoTablero />}>
        <Tablero />
      </Suspense>
    </div>
  );
}

/** ¿Llegó algún bloque? Cada uno depende de un permiso: una cuenta sin módulos no recibe ninguno. */
function tieneContenido(d: ResumenAcademico): boolean {
  const { indicadores: i, bloques: b } = d;
  return (
    i.estudiantes_activos !== undefined ||
    i.cursos_activos !== undefined ||
    i.matriculas_mes !== undefined ||
    d.negocio?.cobrado_mes !== undefined ||
    Object.keys(d.acciones ?? {}).length > 0 ||
    Boolean(d.academico?.satisfaccion || d.academico?.cupos) ||
    Boolean(d.salud_grupo?.cuotas_vencidas) ||
    (d.seguimiento?.aprobaciones_pendientes ?? 0) > 0 ||
    Boolean(b.matriculas_por_mes || b.ultimas_matriculas)
  );
}

async function Tablero() {
  const resultado = await consultarPanel<{ data: ResumenAcademico }>('academico/resumen', rutas.inicio);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver="/admin" />;
  if (resultado.estado !== 'ok') return <EstadoError />;

  const d = resultado.datos.data;
  if (!tieneContenido(d)) {
    return <EstadoVacio titulo="Aún no tienes módulos asignados" texto="Tu cuenta puede entrar al panel, pero no tiene permisos sobre ningún módulo académico." />;
  }

  const { matriculas_por_mes: porMes, ultimas_matriculas: ultimas } = d.bloques;
  const cuotas = d.salud_grupo?.cuotas_vencidas;

  return (
    <div className="space-y-8">
      <IndicadoresTablero datos={d} />

      {/* En móvil va primero lo pendiente; en escritorio queda a la derecha. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-5">
        <div className="min-w-0 space-y-6 xl:order-2 xl:col-span-2">
          <PendientesTablero datos={d} />
          {porMes ? <MatriculasPorMes datos={porMes} /> : null}
        </div>
        <div className="min-w-0 space-y-6 xl:order-1 xl:col-span-3">
          {ultimas ? <UltimasMatriculas filas={ultimas} /> : null}
          {cuotas ? <CuotasVencidas cuotas={cuotas} /> : null}
        </div>
      </div>

      {d.academico?.cupos ? <TableroCupos cupos={d.academico.cupos} /> : null}
    </div>
  );
}

function EsqueletoTablero() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Cargando el tablero">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-32 rounded-card" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <Skeleton className="h-72 rounded-card xl:col-span-3" />
        <Skeleton className="h-72 rounded-card xl:col-span-2" />
      </div>
    </div>
  );
}
