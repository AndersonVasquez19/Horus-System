import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Acción principal a lo ancho del formulario. */
export function BotonPrincipal({ guardando, children }: { guardando: boolean; children: ReactNode }) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={guardando} aria-busy={guardando || undefined}>
      {guardando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

export function EnlaceAcceso({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-control font-medium text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}
