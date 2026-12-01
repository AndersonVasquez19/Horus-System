import { CalendarClock, Clock, ImageOff, MonitorSmartphone, type LucideIcon } from 'lucide-react';
import type { FichaPublica } from '@/features/academico/tipos';
import { fecha } from '@/lib/panel/formato';
import { nombreModalidad, rutaRelativaStorage } from './comun';

const TARJETA = 'rounded-xl border border-panel-border bg-panel-surface p-5 shadow-sm';

function Detalle({ termino, valor }: { termino: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-panel-muted">{termino}</dt>
      <dd className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-panel-text">{valor}</dd>
    </div>
  );
}

/** Ficha guardada: a la izquierda como se ve en la web; a la derecha, el resto de la información y su autorización. */
export function VistaFichaPublica({ ficha, hoy }: { ficha: FichaPublica; hoy: string | null }) {
  const imagen = rutaRelativaStorage(ficha.imagen_url);
  const datos: { icono: LucideIcon; termino: string; valor: string }[] = [
    { icono: MonitorSmartphone, termino: 'Modalidad', valor: nombreModalidad(ficha.modalidad) },
    { icono: Clock, termino: 'Duración', valor: ficha.duracion || '—' },
    { icono: CalendarClock, termino: 'Horario', valor: ficha.horario || '—' },
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-5">
      <section aria-labelledby="ficha-vista-previa" className="overflow-hidden rounded-xl border border-panel-border bg-panel-surface shadow-sm lg:col-span-2">
        <h3 id="ficha-vista-previa" className="border-b border-panel-border px-5 py-3 text-xs font-semibold uppercase tracking-wide text-panel-muted">
          Vista previa en la web
        </h3>
        {imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imagen} alt={`Imagen referencial de ${ficha.titulo}`} className="aspect-video w-full object-cover" />
        ) : (
          <div className="flex h-24 w-full items-center justify-center gap-2 bg-panel-bg text-sm text-panel-muted">
            <ImageOff className="h-6 w-6" aria-hidden="true" />
            Sin imagen
          </div>
        )}
        <div className="space-y-4 p-5">
          <p className="break-words font-heading text-lg font-semibold text-panel-text">{ficha.titulo}</p>
          <p className="break-words text-sm leading-relaxed text-panel-muted">{ficha.resumen}</p>
          <dl className="space-y-2.5 border-t border-panel-border pt-4">
            {datos.map(({ icono: Icono, termino, valor }) => (
              <div key={termino} className="flex items-start gap-2.5 text-sm">
                <Icono className="mt-0.5 h-4 w-4 shrink-0 text-academico-700" aria-hidden="true" />
                <dt className="w-20 shrink-0 text-panel-muted">{termino}</dt>
                <dd className="min-w-0 break-words font-medium text-panel-text">{valor}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="space-y-5 lg:col-span-3">
        <section aria-labelledby="ficha-adicional" className={TARJETA}>
          <h3 id="ficha-adicional" className="font-heading text-base font-semibold text-panel-text">Información adicional</h3>
          <dl className="mt-4 grid gap-5 sm:grid-cols-2">
            <Detalle
              termino="Fecha de inicio"
              valor={ficha.fecha_inicio ? `${fecha(ficha.fecha_inicio)}${hoy && ficha.fecha_inicio <= hoy ? ' (ya no se muestra en la web ni en el chat)' : ''}` : '—'}
            />
            <Detalle termino="Certificación" valor={ficha.certificacion || '—'} />
            <div className="sm:col-span-2"><Detalle termino="Temario" valor={ficha.temario || '—'} /></div>
            <div className="sm:col-span-2"><Detalle termino="Cómo inscribirse" valor={ficha.inscripcion || '—'} /></div>
          </dl>
        </section>

        <section aria-labelledby="ficha-autorizacion" className={TARJETA}>
          <h3 id="ficha-autorizacion" className="font-heading text-base font-semibold text-panel-text">Publicación</h3>
          <dl className="mt-4 grid gap-5 sm:grid-cols-2">
            <Detalle termino="Vigencia" valor={`${fecha(ficha.vigente_desde)} – ${fecha(ficha.vigente_hasta)}`} />
            <Detalle termino="Autorizada el" valor={fecha(ficha.autorizado_en)} />
          </dl>
        </section>
      </div>
    </div>
  );
}
