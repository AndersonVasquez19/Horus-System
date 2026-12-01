'use client';

import { Eye, Loader2 } from 'lucide-react';
import { useLinkStatus } from 'next/link';

/** Icono del enlace «Ver»: gira mientras el servidor prepara la ficha. Debe ir dentro de un `<Link>`. */
export function IconoVer() {
  const { pending } = useLinkStatus();
  return pending ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
  ) : (
    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
  );
}
