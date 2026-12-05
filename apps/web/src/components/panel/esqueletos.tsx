import { Skeleton } from '@/components/ui/skeleton';

/**
 * Esqueleto de una página de listado mientras carga su ruta: cabecera, barra de filtros y filas. Las alturas imitan las
 * del contenido real para que la página no salte al llegar los datos.
 */
export function EsqueletoListado({ etiqueta, filas = 6 }: { etiqueta: string; filas?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={etiqueta}>
      <div className="space-y-2 pb-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-14 rounded-card md:h-16" />
      <div className="overflow-hidden rounded-card border border-border bg-card shadow-card">
        {Array.from({ length: filas }, (_, n) => (
          <div key={n} className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-b-0">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/5" />
            <Skeleton className="ml-auto h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
