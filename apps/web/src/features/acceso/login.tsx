'use client';

import { useRouter } from 'next/navigation';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Campo, CampoClave } from '@/components/shared/ui/campo';
import { llamarBff } from '@/lib/panel/cliente';
import { DESTINO_PREDETERMINADO, destinoSeguro } from '@/lib/panel/redireccion';
import type { SesionPanel } from '@/lib/panel/tipos';
import { BotonPrincipal, EnlaceAcceso } from './comunes';
import { cuerpoLogin, esquemaLogin } from './esquemas';
import { rutas } from '@/lib/panel/rutas';

/**
 * Inicio de sesión del panel. Tras un fallo se borra la contraseña escrita.
 */
export function FormularioLogin() {
  const router = useRouter();

  const f = useFormularioPanel({
    esquema: esquemaLogin,
    valores: { email: '', password: '' },
    enviar: async (d) => {
      const r = await llamarBff<{ data: SesionPanel }>('/api/bff/auth/login', { cuerpo: cuerpoLogin(d) });
      if (!r.ok) {
        f.form.setValue('password', '');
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

  const enCampo = f.error('email') ?? f.error('password');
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
        {...f.registro('email')}
        error={f.error('email')}
      />
      <div>
        <CampoClave etiqueta="Contraseña" autoComplete="current-password" required maxLength={1024} {...f.registro('password')} error={f.error('password')} />
        <p className="mt-1.5 text-right text-sm">
          <EnlaceAcceso href="/recuperar-contrasena">¿Olvidaste tu contraseña?</EnlaceAcceso>
        </p>
      </div>
      <BotonPrincipal guardando={f.guardando}>{f.guardando ? 'Verificando…' : 'Entrar al panel'}</BotonPrincipal>
    </form>
  );
}
