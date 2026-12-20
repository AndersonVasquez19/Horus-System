import { ASPECTO, type EstadoVerificacion } from '@/features/verificacion/textos';

/** Sello circular de estado: anillo doble y el icono del estado. Decorativo; el estado se dice en el título. */
export function SelloEstado({ estado }: { estado: EstadoVerificacion }) {
  const { Icono, tono } = ASPECTO[estado];

  return (
    <div aria-hidden="true" className={`mx-auto flex size-[104px] items-center justify-center rounded-full border-2 p-1.5 ${tono.anillo}`}>
      <div className={`flex size-full items-center justify-center rounded-full border ${tono.anillo} ${tono.fondo} ${tono.texto}`}>
        <Icono className="size-11" strokeWidth={1.75} />
      </div>
    </div>
  );
}
