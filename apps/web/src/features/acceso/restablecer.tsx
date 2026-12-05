'use client';

import { useEffect, useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { CampoClave } from '@/components/shared/ui/campo';
import { Skeleton } from '@/components/ui/skeleton';
import { errorDeCampo, llamarBff } from '@/lib/panel/cliente';
import { BotonPrincipal, EnlaceAcceso } from './comunes';
import { leerEnlace, olvidarEnlace, type EnlaceRestablecer } from './enlace-restablecer';
import { esquemaRestablecer } from './esquemas';

/** Nueva contraseña desde el enlace del correo. Un token o correo rechazado por Laravel pide un enlace nuevo. */
export function FormularioRestablecer() {
  const [enlace, setEnlace] = useState<EnlaceRestablecer | null | undefined>(undefined);
  const [errorEnlace, setErrorEnlace] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  useEffect(() => {
    const resuelto = leerEnlace();
    const id = window.setTimeout(() => setEnlace(resuelto), 0);
    return () => window.clearTimeout(id);
  }, []);

  const f = useFormularioPanel({
    esquema: esquemaRestablecer,
    valores: { password: '', password_confirmation: '' },
    enviar: async (d) => {
      const r = await llamarBff<{ message: string }>('/api/bff/auth/contrasena/restablecer', { cuerpo: { ...enlace, ...d } });
      if (!r.ok) {
        const problema = errorDeCampo(r.error, 'token') ?? errorDeCampo(r.error, 'email');
        if (problema) {
          olvidarEnlace();
          setErrorEnlace(problema);
        }
      }
      return r;
    },
    onExito: (r) => {
      olvidarEnlace();
      setListo(r.message);
    },
  });

  if (enlace === undefined) return <Skeleton className="h-48 rounded-card" aria-label="Leyendo el enlace" />;

  if (listo) {
    return (
      <div className="space-y-5">
        <Alerta tipo="exito">{listo}</Alerta>
        <p className="text-center text-sm">
          <EnlaceAcceso href="/login">Ir a iniciar sesión</EnlaceAcceso>
        </p>
      </div>
    );
  }

  if (!enlace || errorEnlace) {
    return (
      <div className="space-y-5">
        <Alerta tipo="error">{errorEnlace ?? 'El enlace de recuperación no es válido o está incompleto.'}</Alerta>
        <p className="text-center text-sm">
          <EnlaceAcceso href="/recuperar-contrasena">Solicitar un enlace nuevo</EnlaceAcceso>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-5">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <p className="rounded-control border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        Cuenta: <span className="font-medium break-all text-foreground">{enlace.email}</span>
      </p>
      <input type="email" name="username" autoComplete="username" value={enlace.email} readOnly hidden />
      <CampoClave etiqueta="Contraseña nueva" autoComplete="new-password" required minLength={10} maxLength={72} politica {...f.registro('password')} error={f.error('password')} />
      <CampoClave etiqueta="Repite la contraseña" autoComplete="new-password" required maxLength={72} {...f.registro('password_confirmation')} error={f.error('password_confirmation')} />
      <BotonPrincipal guardando={f.guardando}>{f.guardando ? 'Guardando…' : 'Guardar contraseña'}</BotonPrincipal>
    </form>
  );
}
