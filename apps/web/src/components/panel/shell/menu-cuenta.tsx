'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, ChevronDown, LogOut, UserCircle } from 'lucide-react';
import { useState } from 'react';
import { llamarBff } from '@/lib/panel/cliente';
import { rutas, rutasAcceso } from '@/lib/panel/rutas';
import type { UsuarioSesion } from '@/lib/panel/tipos';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Dos iniciales del nombre, para el avatar. */
function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?';
}

/** Menú de la cuenta en la barra superior: perfil, bandeja de notificaciones y cierre de sesión (BFF + Laravel). */
export function MenuCuenta({ usuario }: { usuario: UsuarioSesion }) {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    if (saliendo) return;
    setSaliendo(true);
    // El BFF borra la cookie aunque Laravel no responda.
    await llamarBff('/api/bff/auth/logout', { cuerpo: {} });
    router.replace(rutasAcceso.login);
    router.refresh();
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="inline-flex h-9 items-center gap-2 rounded-control pr-1.5 pl-1 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-accent data-[state=open]:bg-accent">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary" aria-hidden="true">
          {iniciales(usuario.nombre)}
        </span>
        <span className="max-w-52 truncate max-sm:sr-only">{usuario.nombre}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      {/* Radix nombra el menú con el botón (aria-labelledby); aquí se quiere el nombre propio «Menú de cuenta». */}
      <DropdownMenuContent align="end" className="w-60" aria-label="Menú de cuenta" aria-labelledby={undefined}>
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium text-foreground">{usuario.nombre}</span>
          <span className="block truncate text-xs text-muted-foreground">{usuario.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={rutas.perfil}>
            <UserCircle aria-hidden="true" />
            Mi perfil
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={rutas.notificaciones}>
            <Bell aria-hidden="true" />
            Notificaciones
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={saliendo} onSelect={() => void salir()}>
          <LogOut aria-hidden="true" />
          {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
