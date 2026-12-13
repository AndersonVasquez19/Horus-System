import { ChevronRight, ThumbsDown, ThumbsUp } from 'lucide-react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { TextoPlegable } from '@/components/shared/ui/texto-plegable';
import { Card } from '@/components/ui/card';
import { colapsarPuntos } from '@/lib/chat-formato';
import { ocultarEnlaceWhatsapp } from '@/lib/chat-whatsapp';
import { plural } from '@/lib/panel/formato';
import { ETAPAS, etiquetaTema } from './temas';
import type { Conversacion } from './tipos';

function Votos({ utiles, noUtiles }: { utiles: number; noUtiles: number }) {
  if (utiles === 0 && noUtiles === 0) return null;
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium">
      {utiles > 0 ? (
        <span className="inline-flex items-center gap-1 text-success-fg">
          <ThumbsUp className="size-3.5" aria-hidden="true" /> {utiles}
          <span className="sr-only"> votos útiles</span>
        </span>
      ) : null}
      {noUtiles > 0 ? (
        <span className="inline-flex items-center gap-1 text-warning-fg">
          <ThumbsDown className="size-3.5" aria-hidden="true" /> {noUtiles}
          <span className="sr-only"> votos no útiles</span>
        </span>
      ) : null}
    </span>
  );
}

/**
 * Conversaciones agrupadas por visitante, basadas en `Card` de shadcn/ui sobre `<details>` (accesible por teclado
 * y sin JavaScript). La pregunta no se guarda: se muestra la etapa alcanzada, el tema y la respuesta del asistente.
 */
export function ConversacionesAsistente({ conversaciones }: { conversaciones: Conversacion[] }) {
  return (
    <ul className="space-y-3">
      {conversaciones.map((conversacion) => {
        const nombre = conversacion.probador ? 'Prueba interna' : `Visitante ${conversacion.visitante}`;
        return (
          <li key={conversacion.clave}>
            {/* Grupo con nombre: `TextoPlegable` usa `group-open` y, sin nombre, tomaría el estado de esta tarjeta. */}
            <Card asChild className="group/conversacion overflow-hidden">
              <details>
                <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-3.5 outline-offset-[-2px] transition-colors duration-150 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open/conversacion:rotate-90" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h2 className="text-sm font-semibold text-foreground">{nombre}</h2>
                      <p className="text-xs text-muted-foreground tabular">
                        {conversacion.ultima_local} · {plural(conversacion.total, 'consulta')}
                      </p>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {conversacion.etapas.map((etapa) =>
                        ETAPAS[etapa] ? <EtiquetaTono key={etapa} tono={ETAPAS[etapa].tono} texto={ETAPAS[etapa].etiqueta} /> : null,
                      )}
                      {conversacion.privacidad ? <EtiquetaTono tono="neutro" texto="Privacidad" /> : null}
                      {conversacion.contingencia ? <EtiquetaTono tono="aviso" texto="Contingencia" /> : null}
                      <Votos utiles={conversacion.utiles} noUtiles={conversacion.no_utiles} />
                    </div>
                    <p className="mt-2 truncate text-sm text-muted-foreground group-open/conversacion:hidden">
                      <span className="sr-only">Última respuesta: </span>
                      {colapsarPuntos(conversacion.vista_previa)}
                    </p>
                  </div>
                </summary>

                <div className="border-t border-border bg-muted/50 px-5 py-4">
                  {conversacion.total > conversacion.intercambios.length ? (
                    <p className="mb-3 text-xs text-muted-foreground">Se muestran las últimas {conversacion.intercambios.length} consultas.</p>
                  ) : null}
                  <ol className="space-y-4">
                    {conversacion.intercambios.map((intercambio) => (
                      <li key={intercambio.id}>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span className="tabular">{intercambio.hora_local}</span>
                          <span className="font-medium text-foreground">
                            {conversacion.probador ? 'Consulta interna' : 'Visitante consultó'}
                            {intercambio.tema ? ` · ${etiquetaTema(intercambio.tema)}` : ''}
                          </span>
                          {intercambio.privacidad ? (
                            <EtiquetaTono tono="aviso" texto="Bloqueada por privacidad" />
                          ) : intercambio.contingencia ? (
                            <EtiquetaTono tono="aviso" texto="Contingencia" />
                          ) : null}
                        </p>
                        <div className="mt-1.5 flex items-end gap-2">
                          <div className="min-w-0 max-w-2xl wrap-break-word rounded-panel rounded-tl-sm border border-border bg-card px-4 py-2.5 text-sm text-foreground shadow-card">
                            <span className="sr-only">Horus respondió: </span>
                            <TextoPlegable texto={colapsarPuntos(ocultarEnlaceWhatsapp(intercambio.respuesta))} limite={320} />
                          </div>
                          {intercambio.voto === 'up' ? <EtiquetaTono tono="exito" texto="Útil" /> : null}
                          {intercambio.voto === 'down' ? <EtiquetaTono tono="aviso" texto="No útil" /> : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </details>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
