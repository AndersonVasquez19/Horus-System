'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Campo, CampoClave } from '@/components/shared/ui/campo';
import { llamarBff } from '@/lib/panel/cliente';
import { DESTINO_PREDETERMINADO, destinoSeguro } from '@/lib/panel/redireccion';
import type { SesionPanel } from '@/lib/panel/tipos';
import { BotonPrincipal, EnlaceAcceso } from './comunes';
import { crearEsquemaLogin, cuerpoLogin } from './esquemas';
import { rutas } from '@/lib/panel/rutas';

/**
 * Inicio de sesión. Si la cuenta tiene 2FA, Laravel responde `2fa_requerido` y aparece el campo del código; cambiar el
 * correo lo retira. Tras un fallo sin 2FA se borra la contraseña escrita.
 */
export function FormularioLogin() {
  const router = useRouter();
  const [requiere2fa, setRequiere2fa] = useState(false);
  const esquema = useMemo(() => crearEsquemaLogin(requiere2fa), [requiere2fa]);

  const f = useFormularioPanel({
    esquema,
    valores: { email: '', password: '', codigo_2fa: '' },
    enviar: async (d) => {
      const r = await llamarBff<{ data: SesionPanel }>('/api/bff/auth/login', { cuerpo: cuerpoLogin(d) });
      if (!r.ok) {
        if (r.error.code === '2fa_requerido') setRequiere2fa(true);
        else if (!requiere2fa) f.form.setValue('password', '');
      }
      return r;
    },
    onExito: () => {
      // Sin destino pedido se entra directo al panel académico (`/admin` solo resuelve la sesión y redirige).
      const destino = destinoSeguro(new URLSearchParams(window.location.search).get('next'));
      router.replace(destino === DESTINO_PREDETERMINADO ? rutas.inicio : destino);
      router.refresh();
    },
  });

  // `2fa_requerido` llega con el error en `codigo_2fa`: si un campo ya lo muestra, no se repite arriba.
  const enCampo = f.error('email') ?? f.error('password') ?? f.error('codigo_2fa');
  const general = enCampo ? null : f.errorGeneral;

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-5">
      {general ? <Alerta tipo="error">{general}</Alerta> : null}
      <Campo
        etiqueta="Correo electrónico"
        type="email"
        autoComplete="username"
        inputMode="email"
        required
        maxLength={255}
        placeholder="tu@correo.com"
        {...f.registro('email', {
          onChange: () => {
            if (!requiere2fa) return;
            setRequiere2fa(false);
            f.form.setValue('codigo_2fa', '');
          },
        })}
        error={f.error('email')}
      />
      <div>
        <CampoClave etiqueta="Contraseña" autoComplete="current-password" required maxLength={1024} {...f.registro('password')} error={f.error('password')} />
        <p className="mt-1.5 text-right text-sm">
          <EnlaceAcceso href="/recuperar-contrasena">¿Olvidaste tu contraseña?</EnlaceAcceso>
        </p>
      </div>
      {requiere2fa ? (
        <Campo
          etiqueta="Código de verificación en dos pasos (2FA)"
          required
          autoComplete="one-time-code"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={32}
          filtro="codigo_2fa"
          placeholder="000000 o código de recuperación"
          ayuda="El código de 6 dígitos de tu app autenticadora o un código de recuperación."
          autoFocus
          {...f.registro('codigo_2fa')}
          error={f.error('codigo_2fa')}
        />
      ) : null}
      <BotonPrincipal guardando={f.guardando}>{f.guardando ? 'Verificando…' : 'Entrar al panel'}</BotonPrincipal>
    </form>
  );
}
