import { Badge } from '@/components/ui/badge';
import { estado, type DominioEstado, type Tono } from '@/lib/panel/estados';

/**
 * Estado de dominio como etiqueta: el texto y el tono salen de `lib/panel/estados.ts`, nunca de la vista. Lleva un
 * punto del mismo tono, así que el estado no depende solo del color de fondo.
 */
export function EtiquetaEstado({ dominio, valor, className }: { dominio: DominioEstado; valor: string | null | undefined; className?: string }) {
  const { texto, tono } = estado(dominio, valor);
  return <EtiquetaTono tono={tono} texto={texto} className={className} />;
}

/** Color del punto de cada tono (etiquetas, línea de tiempo, pendientes del tablero). */
export const PUNTO_TONO: Record<Tono, string> = {
  exito: 'bg-success-solid',
  aviso: 'bg-warning-solid',
  peligro: 'bg-danger-solid',
  info: 'bg-info-solid',
  progreso: 'bg-progress-solid',
  neutro: 'bg-neutral-solid',
};

/** Etiqueta con un tono explícito, para valores que no son un estado de dominio (p. ej. «Vence hoy»). */
export function EtiquetaTono({ tono, texto, className }: { tono: Tono; texto: string; className?: string }) {
  return (
    <Badge variant={tono} className={className}>
      <span className={`size-1.5 shrink-0 rounded-full ${PUNTO_TONO[tono]}`} aria-hidden="true" />
      {texto}
    </Badge>
  );
}
