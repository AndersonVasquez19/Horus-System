import Link from 'next/link';
import { GraficoBarras } from '@/components/panel/grafico-barras';
import { Seccion } from '@/components/panel/seccion';
import { TarjetaKpi } from '@/components/panel/tarjeta-kpi';
import { Card, CardContent } from '@/components/ui/card';
import { plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';
import { etiquetaTema } from './temas';
import type { Metricas } from './tipos';

const porcentaje = (parte: number, total: number) => (total === 0 ? '—' : `${Math.round((parte / total) * 100)}%`);

/** Conversaciones del periodo, con filtros opcionales: cada cifra del resumen lleva a las suyas. */
const conversacionesDe = (dias: number, filtros: { etapa?: string; intent?: string } = {}) => rutas.asistente({ vista: 'conversaciones', ...filtros, dias });

function SelectorPeriodo({ dias }: { dias: number }) {
  return (
    <nav aria-label="Periodo del resumen" className="inline-flex rounded-control border border-border bg-card p-0.5 shadow-card">
      {[7, 30].map((opcion) => (
        <Link
          key={opcion}
          href={rutas.asistente({ dias: opcion })}
          aria-current={opcion === dias ? 'true' : undefined}
          className={cn(
            'inline-flex min-h-8 items-center rounded-[calc(var(--radius-control)-2px)] px-3 text-sm font-medium transition-colors duration-150',
            opcion === dias ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {opcion} días
        </Link>
      ))}
    </nav>
  );
}

/** Embudo de intención: cuántas conversaciones llegaron a cada etapa. Cada fila abre esas conversaciones. */
function Alcance({ metricas }: { metricas: Metricas }) {
  const { etapas, conversaciones: total, dias } = metricas;
  const filas: { nombre: string; valor: number | null; href: string; conPorcentaje: boolean }[] = [
    { nombre: 'Todas las conversaciones', valor: total, href: conversacionesDe(dias), conPorcentaje: false },
    { nombre: 'Mostraron interés', valor: etapas.interesado, href: conversacionesDe(dias, { etapa: 'interesado' }), conPorcentaje: true },
    { nombre: 'Quieren matricularse', valor: etapas.matricula, href: conversacionesDe(dias, { etapa: 'matricula' }), conPorcentaje: true },
    ...(etapas.whatsapp !== null ? [{ nombre: 'Abrieron WhatsApp', valor: etapas.whatsapp, href: conversacionesDe(dias, { etapa: 'whatsapp' }), conPorcentaje: true }] : []),
  ];
  const clase = 'grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 rounded-control px-2 py-2 text-sm sm:grid-cols-[13rem_1fr_6rem]';

  return (
    <Seccion id="titulo-alcance" titulo="¿Hasta dónde llegan?" descripcion={`Embudo de interés en las conversaciones de los últimos ${dias} días. Haz clic en una etapa para verlas.`}>
      <ul className="space-y-0.5">
        {filas.map(({ nombre, valor, href, conPorcentaje }) => {
          const contenido = (
            <>
              <span className="text-foreground">{nombre}</span>
              <span className="order-last h-1.5 overflow-hidden rounded-full bg-muted max-sm:col-span-2 sm:order-0" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${total === 0 || valor === null ? 0 : (valor / total) * 100}%` }} />
              </span>
              <span className="text-right font-medium text-foreground tabular">
                {valor === null ? '—' : valor}
                {valor !== null && total > 0 && conPorcentaje ? <span className="ml-2 font-normal text-muted-foreground">{porcentaje(valor, total)}</span> : null}
              </span>
            </>
          );
          return (
            <li key={nombre}>
              {valor === null || valor === 0 ? (
                <div className={clase}>{contenido}</div>
              ) : (
                <Link href={href} className={cn(clase, 'transition-colors duration-150 hover:bg-accent')}>
                  {contenido}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {etapas.contacto > 0 || etapas.reclamos > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Derivaciones:{' '}
          <Link href={conversacionesDe(dias, { etapa: 'contacto' })} className="font-medium text-primary underline-offset-2 hover:underline">
            {etapas.contacto} {etapas.contacto === 1 ? 'pidió' : 'pidieron'} contacto
          </Link>{' '}
          ·{' '}
          <Link href={conversacionesDe(dias, { etapa: 'reclamos' })} className="font-medium text-primary underline-offset-2 hover:underline">
            {etapas.reclamos} {etapas.reclamos === 1 ? 'consultó' : 'consultaron'} reclamos
          </Link>
        </p>
      ) : null}
    </Seccion>
  );
}

/** Temas más consultados. Las barras son decorativas: el nombre y el total de cada tema están escritos. */
function Temas({ metricas }: { metricas: Metricas }) {
  const maximo = Math.max(1, ...metricas.temas.map((t) => t.total));
  return (
    <Seccion id="titulo-temas" titulo="¿Sobre qué preguntan?" descripcion={`Temas más consultados en ${metricas.dias} días.`}>
      {metricas.temas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay consultas con tema registrado.</p>
      ) : (
        <ul className="space-y-3">
          {metricas.temas.map((tema) => (
            <li key={tema.nombre} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-foreground">{etiquetaTema(tema.nombre)}</span>
                <span className="font-medium text-foreground tabular">{tema.total}</span>
              </div>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(tema.total / maximo) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

/** Resumen de uso del asistente en el periodo elegido. */
export function MetricasAsistente({ metricas }: { metricas: Metricas }) {
  const { votos, dias } = metricas;
  const totalVotos = votos === null ? 0 : votos.utiles + votos.no_utiles;
  const promedio = metricas.conversaciones === 0 ? null : (metricas.consultas / metricas.conversaciones).toFixed(1).replace('.0', '');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {metricas.separa_canal ? 'Consultas registradas en el sitio público.' : `Actividad registrada en los últimos ${dias} días.`}
        </p>
        <SelectorPeriodo dias={dias} />
      </div>

      <section aria-label="Cifras del asistente" className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4', votos !== null ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
        <TarjetaKpi
          etiqueta="Conversaciones"
          valor={String(metricas.conversaciones)}
          detalle={promedio === null ? 'Todavía no hay conversaciones.' : `${promedio} consultas por conversación.`}
          href={conversacionesDe(dias)}
        />
        <TarjetaKpi etiqueta="Consultas" valor={String(metricas.consultas)} detalle={`En los últimos ${dias} días.`} />
        <TarjetaKpi
          etiqueta="Respondidas"
          valor={porcentaje(metricas.respondidas, metricas.respondidas + metricas.contingencia)}
          detalle={`${metricas.contingencia} con contingencia o bloqueo de privacidad${metricas.sin_origen > 0 ? ` · ${metricas.sin_origen} antiguas sin ese dato` : ''}.`}
        />
        {votos !== null ? (
          <TarjetaKpi
            etiqueta="Votos útiles"
            valor={porcentaje(votos.utiles, totalVotos)}
            detalle={totalVotos === 0 ? 'Todavía no hay votos.' : `${plural(votos.utiles, 'útil', 'útiles')} y ${plural(votos.no_utiles, 'no útil', 'no útiles')}.`}
          />
        ) : null}
      </section>

      <Alcance metricas={metricas} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Seccion id="titulo-por-dia" titulo="Consultas por día" descripcion="Últimos 7 días, hora de Lima.">
          <GraficoBarras titulo="Consultas por día" columna="Día" datos={metricas.por_dia} resaltarUltima />
        </Seccion>
        <Temas metricas={metricas} />
      </div>

      <Card>
        <CardContent className="py-4">
          <p className="text-sm text-foreground">
            <span className="font-medium">Consultas sin dato publicado: </span>
            {metricas.con_tema === 0
              ? '— (todavía no hay consultas con tema registrado).'
              : `${metricas.sin_dato} de ${plural(metricas.con_tema, 'consulta con tema', 'consultas con tema')}.${metricas.sin_dato > 0 ? ' El asistente indica que no cuenta con el dato en lugar de inventarlo.' : ''}`}{' '}
            {metricas.sin_dato > 0 ? (
              <Link href={conversacionesDe(dias, { intent: 'sin_dato' })} className="font-medium text-primary underline-offset-2 hover:underline">
                Ver conversaciones
              </Link>
            ) : null}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
