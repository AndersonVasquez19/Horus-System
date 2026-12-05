import Image from 'next/image';

/** Logo oficial de Horus (el mismo del sitio y del login de Laravel). Decorativo: el nombre va siempre en texto. */
export function LogoHorus({ className = '', prioridad = false }: { className?: string; prioridad?: boolean }) {
  return (
    <Image
      src="/images/index/logos/logo-horus.png"
      alt=""
      width={588}
      height={425}
      priority={prioridad}
      className={className}
    />
  );
}
