import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import type { ResumenAcademico } from '@/features/academico/tipos';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { GraficoBarras } from '@/components/panel/grafico-barras';
import { Seccion } from '@/components/panel/seccion';
import { Button } from '@/components/ui/button';
import { fecha, moneda } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { enlaceWaMe, mensajeRecordatorioCuota } from '@/lib/panel/whatsapp-plantillas';

type Bloques = ResumenAcademico['bloques'];
type CuotaVencida = NonNullable<NonNullable<ResumenAcademico['salud_grupo']>['cuotas_vencidas']>[number];

export function MatriculasPorMes({ datos }: { datos: NonNullable<Bloques['matriculas_por_mes']> }) {
  return (
    <Seccion id="titulo-tendencia" titulo="Matrículas por mes" descripcion="Últimos meses; el último es el mes en curso.">
      <GraficoBarras titulo="Matrículas registradas por mes" datos={datos} resaltarUltima />
    </Seccion>
  );
}

export function UltimasMatriculas({ filas }: { filas: NonNullable<Bloques['ultimas_matriculas']> }) {
  return (
    <Seccion
      id="titulo-ultimas"
      titulo="Últimas matrículas"
      sinRelleno
      acciones={
        <Button variant="link" size="sm" asChild>
          <Link href={rutas.matriculas.listado()}>Ver todas</Link>
        </Button>
      }
    >
      {filas.length === 0 ? (
        <p className="border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">Todavía no hay matrículas registradas.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {filas.map((m) => (
            <li key={m.id} className="flex items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1">
                <Link href={rutas.matriculas.detalle(m.id)} className="block truncate text-sm font-medium text-foreground hover:text-primary">
                  {m.estudiante ?? 'Estudiante sin nombre'}
                </Link>
                <p className="truncate text-xs text-muted-foreground">{m.curso ?? '—'}</p>
              </div>
              <EtiquetaEstado dominio="matricula" valor={m.estado} />
              <time dateTime={m.fecha ?? undefined} className="w-24 shrink-0 text-right text-xs text-muted-foreground tabular max-sm:hidden">
                {fecha(m.fecha)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

/** Cuotas vencidas con recordatorio por WhatsApp (enlace `wa.me`: no usa API ni envía nada por sí solo). */
export function CuotasVencidas({ cuotas }: { cuotas: readonly CuotaVencida[] }) {
  return (
    <Seccion id="titulo-cuotas" titulo="Cuotas vencidas" descripcion="Recuérdalas por WhatsApp con un mensaje ya redactado." sinRelleno>
      {cuotas.length === 0 ? (
        <p className="border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">No hay cuotas vencidas.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {cuotas.map((c, i) => {
            const wa = enlaceWaMe(c.telefono, mensajeRecordatorioCuota({ estudiante: c.estudiante, curso: c.concepto, saldo: c.saldo, vence: fecha(c.vence) }));
            const destino = c.matricula_id ? rutas.matriculas.detalle(c.matricula_id) : rutas.matriculas.listado({ estado_cobro: 'pendiente' });
            return (
              <li key={`${c.obligacion}-${c.vence}-${i}`} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={destino} className="block truncate text-sm font-medium text-foreground hover:text-primary">
                    {c.estudiante}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.concepto} · venció el <time dateTime={c.vence}>{fecha(c.vence)}</time>
                  </p>
                </div>
                <span className="text-sm font-semibold text-danger-fg tabular">{moneda(c.saldo)}</span>
                {wa ? (
                  <Button variant="outline" size="icon-sm" asChild>
                    <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Recordar la cuota vencida a ${c.estudiante} por WhatsApp`}>
                      <MessageCircle aria-hidden="true" />
                    </a>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Seccion>
  );
}
