import type { ResumenAcademico } from '@/features/academico/tipos';
import { TarjetaKpi, type Variacion } from '@/components/panel/tarjeta-kpi';
import { moneda, numero, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

/** Variación porcentual frente al mes anterior; sin base (0 o ausente) no hay porcentaje que mostrar. */
function variacionMensual(actual: number, anterior: number | undefined): Variacion | undefined {
  if (anterior === undefined || anterior === 0) return undefined;
  return { valor: ((actual - anterior) / anterior) * 100, referencia: 'vs. mes anterior' };
}

function detalleSaldo(cuotas: NonNullable<ResumenAcademico['acciones']>['cuotas'], cantidad: number): string {
  const partes = [plural(cantidad, 'matrícula con saldo', 'matrículas con saldo')];
  if (cuotas && cuotas.vencidas > 0) partes.push(`${plural(cuotas.vencidas, 'cuota vencida', 'cuotas vencidas')} (${moneda(cuotas.monto_vencido)})`);
  return partes.join(' · ');
}

/**
 * Cifras principales del mes. Cada bloque llega del servidor solo con el permiso de su módulo: aquí se pinta lo que
 * venga, nunca se calcula ni se oculta nada en el navegador. Sin cifras de dinero ni de matrículas (p. ej. una
 * secretaría sin esos permisos), se muestran los totales del directorio.
 */
export function IndicadoresTablero({ datos }: { datos: ResumenAcademico }) {
  const i = datos.indicadores;
  const a = datos.acciones ?? {};
  const n = datos.negocio ?? {};
  const serie = datos.bloques.matriculas_por_mes;

  const tarjetas = [
    i.matriculas_mes !== undefined && (
      <TarjetaKpi
        key="matriculas"
        etiqueta="Matrículas del mes"
        valor={numero(i.matriculas_mes)}
        variacion={variacionMensual(i.matriculas_mes, i.matriculas_mes_anterior)}
        detalle={i.matriculas_mes_anterior === 0 ? 'Sin matrículas el mes anterior.' : undefined}
        serie={serie?.map((m) => m.total)}
        descripcionSerie={serie ? `Matrículas por mes: ${serie.map((m) => `${m.etiqueta} ${m.total}`).join(', ')}.` : undefined}
        href={rutas.matriculas.listado()}
      />
    ),
    n.cobrado_mes !== undefined && (
      <TarjetaKpi key="cobrado" etiqueta="Cobrado en el mes" valor={moneda(n.cobrado_mes)} detalle="Pagos confirmados, menos reversos." href={rutas.matriculas.listado({ estado_cobro: 'pagada' })} />
    ),
    a.matriculas_con_saldo && (
      <TarjetaKpi
        key="saldo"
        etiqueta="Saldo por cobrar"
        valor={moneda(a.matriculas_con_saldo.monto)}
        detalle={detalleSaldo(a.cuotas, a.matriculas_con_saldo.cantidad)}
        href={rutas.matriculas.listado({ estado_cobro: 'con_saldo' })}
      />
    ),
    a.pagos_por_confirmar && (
      <TarjetaKpi
        key="confirmar"
        etiqueta="Pagos por confirmar"
        valor={numero(a.pagos_por_confirmar.cantidad)}
        detalle={a.pagos_por_confirmar.cantidad > 0 ? `${moneda(a.pagos_por_confirmar.monto)} esperando confirmación.` : 'Ninguno pendiente.'}
        href={rutas.matriculas.listado({ estado_cobro: 'pendiente' })}
      />
    ),
  ].filter(Boolean);

  if (tarjetas.length === 0) {
    if (i.estudiantes_activos !== undefined) {
      tarjetas.push(<TarjetaKpi key="estudiantes" etiqueta="Estudiantes activos" valor={numero(i.estudiantes_activos)} href={rutas.estudiantes.listado()} />);
    }
    if (i.cursos_activos !== undefined) {
      tarjetas.push(<TarjetaKpi key="cursos" etiqueta="Cursos activos" valor={numero(i.cursos_activos)} href={rutas.cursos.listado()} />);
    }
  }
  if (tarjetas.length === 0) return null;

  return (
    <section aria-label="Cifras del mes" className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
      {tarjetas}
    </section>
  );
}
