import { MapPin, Phone } from 'lucide-react';
import { CONTACT_INFO } from '@/data/contactos';
import { SelloTejido } from '@/components/home/tejido';

/**
 * Horarios y ubicación. Los datos salen de `CONTACT_INFO` (horario confirmado por el propietario el 26/11/2026);
 * no se escriben a mano aquí para que no diverjan de Contactos.
 */
export function ScheduleLocation({ title = 'Horarios y ubicación' }: { title?: string }) {
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACT_INFO.mapQuery)}`;

  return (
    <section aria-labelledby="ubicacion-titulo" className="superficie-clara bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:py-28">
        <div className="lg:col-span-5">
          <SelloTejido tono="tinta" className="mb-8 h-8 w-8" />
          <h2
            id="ubicacion-titulo"
            className="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          >
            {title}
          </h2>

          <h3 className="mt-10 font-heading text-sm font-bold uppercase tracking-[0.14em] text-ink">Horario de atención</h3>
          <dl className="mt-4 border-t-2 border-ink">
            {CONTACT_INFO.hours.map((h) => (
              <div key={h.days} className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-hilo py-3.5">
                <dt className="font-medium text-ink">{h.days}</dt>
                <dd className="tabular-nums text-tinta-suave">{h.time}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-10 font-heading text-sm font-bold uppercase tracking-[0.14em] text-ink">Dirección</h3>
          <address className="mt-3 not-italic leading-relaxed text-tinta-suave">{CONTACT_INFO.address}</address>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={mapa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-ink-light"
            >
              <MapPin aria-hidden="true" className="h-4 w-4 text-gold" />
              Cómo llegar
              <span className="sr-only"> (abre Google Maps en una pestaña nueva)</span>
            </a>
            <a
              href={`tel:+${CONTACT_INFO.phoneClean}`}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-ink/25 px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-niebla"
            >
              <Phone aria-hidden="true" className="h-4 w-4" />
              {CONTACT_INFO.phone}
            </a>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="relative h-full min-h-[20rem] overflow-hidden rounded-md border border-hilo bg-niebla">
            <iframe
              title="Mapa: ubicación de Horus Group en Cajamarca"
              src={`https://www.google.com/maps?q=${encodeURIComponent(CONTACT_INFO.mapQuery)}&z=16&output=embed`}
              className="absolute inset-0 block h-full w-full border-0"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <div aria-hidden="true" className="mt-2 h-[5px] w-full listas-fina" />
        </div>
      </div>
    </section>
  );
}
