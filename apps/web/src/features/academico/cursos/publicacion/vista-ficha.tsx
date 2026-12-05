import { CalendarClock, Clock, ImageOff, MonitorSmartphone, type LucideIcon } from 'lucide-react';
import { ListaDatos, Seccion } from '@/components/panel/seccion';
import type { FichaPublica } from '@/features/academico/tipos';
import { fecha } from '@/lib/panel/formato';
import { nombreModalidad, rutaRelativaStorage } from './comun';

const multilinea = (valor: string | null | undefined) => <span className="block font-normal leading-relaxed whitespace-pre-line">{valor || '—'}</span>;

/** Ficha guardada: a la izquierda, la tarjeta tal como se ve en la web; a la derecha, el resto de datos y su autorización. */
export function VistaFichaPublica({ ficha, hoy }: { ficha: FichaPublica; hoy: string | null }) {
  const imagen = rutaRelativaStorage(ficha.imagen_url);
  const datos: { icono: LucideIcon; termino: string; valor: string }[] = [
    { icono: MonitorSmartphone, termino: 'Modalidad', valor: nombreModalidad(ficha.modalidad) },
    { icono: Clock, termino: 'Duración', valor: ficha.duracion || '—' },
    { icono: CalendarClock, termino: 'Horario', valor: ficha.horario || '—' },
  ];
  const inicioPasado = hoy !== null && Boolean(ficha.fecha_inicio) && (ficha.fecha_inicio ?? '') <= hoy;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-5">
      <section aria-labelledby="ficha-vista-previa" className="overflow-hidden rounded-card border border-border bg-card shadow-card lg:col-span-2">
        <h2 id="ficha-vista-previa" className="border-b border-border px-5 py-3 text-xs font-medium text-muted-foreground">
          Vista previa en la web
        </h2>
        {imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imagen} alt={`Imagen referencial de ${ficha.titulo}`} className="aspect-video w-full object-cover" />
        ) : (
          <div className="flex h-24 w-full items-center justify-center gap-2 bg-muted text-sm text-muted-foreground">
            <ImageOff className="size-5" aria-hidden="true" />
            Sin imagen
          </div>
        )}
        <div className="space-y-3 p-5">
          <p className="text-lg font-semibold wrap-break-word text-foreground">{ficha.titulo}</p>
          <p className="text-sm leading-relaxed wrap-break-word text-muted-foreground">{ficha.resumen}</p>
          <dl className="space-y-2.5 border-t border-border pt-4">
            {datos.map(({ icono: Icono, termino, valor }) => (
              <div key={termino} className="flex items-start gap-2.5 text-sm">
                <Icono className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <dt className="w-20 shrink-0 text-muted-foreground">{termino}</dt>
                <dd className="min-w-0 font-medium wrap-break-word text-foreground">{valor}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="space-y-4 lg:col-span-3">
        <Seccion id="ficha-adicional" titulo="Información adicional">
          <ListaDatos
            filas={[
              ['Fecha de inicio', ficha.fecha_inicio ? `${fecha(ficha.fecha_inicio)}${inicioPasado ? ' (ya no se muestra en la web ni en el chat)' : ''}` : '—'],
              ['Certificación', ficha.certificacion || '—'],
              ['Temario', multilinea(ficha.temario)],
              ['Cómo inscribirse', multilinea(ficha.inscripcion)],
            ]}
          />
        </Seccion>

        <Seccion id="ficha-autorizacion" titulo="Publicación">
          <ListaDatos
            filas={[
              ['Vigencia', <span key="vigencia" className="tabular">{fecha(ficha.vigente_desde)} – {fecha(ficha.vigente_hasta)}</span>],
              ['Autorizada el', <span key="autorizada" className="tabular">{fecha(ficha.autorizado_en)}</span>],
            ]}
          />
        </Seccion>
      </div>
    </div>
  );
}
