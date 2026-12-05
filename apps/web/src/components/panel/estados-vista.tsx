import Link from 'next/link';
import { AlertTriangle, Inbox, SearchX, ShieldAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';
import { BotonReintentar } from './boton-reintentar';

/*
 * Estados de una vista sin datos: vacío, sin resultados, error, sin permiso y no encontrado. Un solo componente para
 * todo el panel; cada página solo elige cuál y, si quiere, cambia el texto.
 */

interface EstadoProps {
  titulo: string;
  texto?: ReactNode;
  accion?: ReactNode;
  /** Dentro de una tarjeta (tabla vacía): sin borde propio. */
  integrado?: boolean;
}

function Estado({ Icono, titulo, texto, accion, rol, integrado = false }: EstadoProps & { Icono: LucideIcon; rol: 'alert' | 'status' }) {
  return (
    <div
      role={rol}
      className={cn(
        'flex flex-col items-center justify-center px-6 py-14 text-center',
        !integrado && 'rounded-card border border-dashed border-border-strong bg-card',
      )}
    >
      <span className="mb-4 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
        <Icono className="size-5" strokeWidth={1.75} />
      </span>
      <p className="text-base font-semibold text-foreground">{titulo}</p>
      {texto ? <p className="mt-1 max-w-md text-sm text-pretty text-muted-foreground">{texto}</p> : null}
      {accion ? <div className="mt-5 flex flex-wrap justify-center gap-2">{accion}</div> : null}
    </div>
  );
}

export function EstadoVacio(props: EstadoProps) {
  return <Estado Icono={Inbox} rol="status" {...props} />;
}

export function EstadoSinResultados({ titulo = 'Ningún resultado con estos filtros', texto = 'Prueba con otra búsqueda o quita algún filtro.', ...props }: Partial<EstadoProps>) {
  return <Estado Icono={SearchX} rol="status" titulo={titulo} texto={texto} {...props} />;
}

/** Error de carga. Sin `accion` propia ofrece «Reintentar». */
export function EstadoError({ titulo = 'No se pudo cargar la información', texto = 'Puede ser un corte momentáneo de conexión con el servidor.', accion, ...props }: Partial<EstadoProps>) {
  return <Estado Icono={AlertTriangle} rol="alert" titulo={titulo} texto={texto} accion={accion ?? <BotonReintentar />} {...props} />;
}

export function EstadoProhibido({ volver = rutas.inicio }: { volver?: string }) {
  return (
    <Estado
      Icono={ShieldAlert}
      rol="alert"
      titulo="No tienes permiso para ver esta sección"
      texto="Si necesitas acceso, solicítalo a un administrador."
      accion={
        <Button asChild variant="outline">
          <Link href={volver}>Volver al inicio del panel</Link>
        </Button>
      }
    />
  );
}

export function EstadoNoEncontrado({ volver = rutas.inicio }: { volver?: string }) {
  return (
    <Estado
      Icono={SearchX}
      rol="status"
      titulo="Página no encontrada"
      texto="La dirección no existe o fue retirada del panel."
      accion={
        <Button asChild>
          <Link href={volver}>Volver al panel</Link>
        </Button>
      }
    />
  );
}
