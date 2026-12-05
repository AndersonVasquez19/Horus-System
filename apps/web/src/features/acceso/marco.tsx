'use client';

import { KeyRound, LockKeyhole, MailCheck, ShieldCheck, UserCheck, type LucideIcon } from 'lucide-react';
import { useSelectedLayoutSegment } from 'next/navigation';
import { LogoHorus } from '@/components/panel/logo-horus';

interface ContextoRuta {
  titulo: string;
  descripcion: string;
  nota: string;
  Icono: LucideIcon;
}

const CONTEXTO: Record<string, ContextoRuta> = {
  login: {
    titulo: 'Gestión académica y administrativa',
    descripcion: 'Acceso interno para coordinar cursos, convocatorias, matrículas y comprobantes de Horus Group SRL.',
    nota: 'Compatible con la verificación en dos pasos (2FA).',
    Icono: ShieldCheck,
  },
  registro: {
    titulo: 'Alta de cuenta en el sistema',
    descripcion: 'Registra tus datos para solicitar acceso. Los permisos del panel los asigna un administrador.',
    nota: 'Las cuentas nuevas empiezan sin acceso hasta que se habilitan.',
    Icono: UserCheck,
  },
  'recuperar-contrasena': {
    titulo: 'Recuperación de acceso',
    descripcion: 'Solicita un enlace temporal para restablecer tu contraseña. Llega al correo registrado.',
    nota: 'El enlace es de un solo uso y vence en 60 minutos.',
    Icono: MailCheck,
  },
  'restablecer-contrasena': {
    titulo: 'Define una contraseña nueva',
    descripcion: 'Usa al menos 10 caracteres con mayúsculas, minúsculas y números.',
    nota: 'Al guardarla se cierran todas tus sesiones abiertas.',
    Icono: KeyRound,
  },
};

function Marca({ tamano }: { tamano: 'grande' | 'compacta' }) {
  return (
    <div className="flex items-center gap-3">
      <LogoHorus className={tamano === 'grande' ? 'h-10 w-auto shrink-0' : 'h-8 w-auto shrink-0'} prioridad />
      <div className="leading-tight">
        <p className="text-sm font-semibold tracking-tight text-foreground">Horus Group</p>
        <p className="text-xs text-muted-foreground">Gestión académica</p>
      </div>
    </div>
  );
}

/** Columna de marca (escritorio) con el texto de la ruta activa. El oro es solo el filete de marca. */
export function ColumnaMarca() {
  const segmento = useSelectedLayoutSegment();
  const c = (segmento ? CONTEXTO[segmento] : undefined) ?? CONTEXTO.login!;
  return (
    <aside aria-label="Horus Group" className="hidden flex-col justify-between border-r border-sidebar-border bg-sidebar p-10 lg:flex xl:p-14">
      <Marca tamano="grande" />
      <div className="max-w-sm py-12">
        <span aria-hidden="true" className="mb-6 block h-0.5 w-10 rounded-full bg-brand" />
        <p className="text-3xl font-semibold tracking-tight text-balance text-foreground">{c.titulo}</p>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{c.descripcion}</p>
        <p className="mt-8 flex items-start gap-2.5 border-t border-sidebar-border pt-5 text-sm text-muted-foreground">
          <c.Icono className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          {c.nota}
        </p>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LockKeyhole className="size-3.5" aria-hidden="true" />
        Uso interno · Horus Group SRL · Cajamarca, Perú
      </p>
    </aside>
  );
}

/** Banda superior para pantallas menores que `lg`. */
export function CabeceraMovil() {
  return (
    <header className="border-b border-sidebar-border bg-sidebar px-5 py-3.5 lg:hidden">
      <div className="mx-auto w-full max-w-md">
        <Marca tamano="compacta" />
      </div>
    </header>
  );
}

/** H1 y entradilla de cada página de acceso. */
export function EncabezadoAcceso({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance text-foreground">{titulo}</h1>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{descripcion}</p>
    </div>
  );
}
