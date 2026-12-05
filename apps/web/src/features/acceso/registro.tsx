'use client';

import { useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Campo, CampoClave } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import { llamarBff } from '@/lib/panel/cliente';
import { BotonPrincipal, EnlaceAcceso } from './comunes';
import { cuerpoRegistro, esquemaRegistro, type DatosRegistro } from './esquemas';

const VALORES: DatosRegistro = { name: '', email: '', password: '', password_confirmation: '', terms: false };

function EnlaceLogin() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      ¿Ya tienes cuenta? <EnlaceAcceso href="/login">Inicia sesión</EnlaceAcceso>
    </p>
  );
}

/** Alta de cuenta. La cuenta nace sin roles: un administrador la habilita después. */
export function FormularioRegistro() {
  const [creada, setCreada] = useState<string | null>(null);
  const f = useFormularioPanel({
    esquema: esquemaRegistro,
    valores: VALORES,
    enviar: (d) => llamarBff<{ message: string }>('/api/bff/auth/registro', { cuerpo: cuerpoRegistro(d) }),
    // En un 422 (p. ej. correo duplicado) se conserva lo escrito; solo al terminar se descarta.
    onExito: (r) => setCreada(r.message),
  });
  const errorTerminos = f.error('terms');

  if (creada) {
    return (
      <div className="space-y-5">
        <Alerta tipo="exito">{creada}</Alerta>
        <p className="text-sm leading-6 text-muted-foreground">
          Cuando un administrador habilite tu acceso podrás iniciar sesión con tu correo y la contraseña que acabas de crear.
        </p>
        <EnlaceLogin />
      </div>
    );
  }

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <Campo etiqueta="Nombre completo" autoComplete="name" required maxLength={120} filtro="letras" placeholder="Nombres y apellidos" {...f.registro('name')} error={f.error('name')} />
      <Campo
        etiqueta="Correo electrónico"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        maxLength={255}
        placeholder="tu@correo.com"
        {...f.registro('email')}
        error={f.error('email')}
      />
      <CampoClave etiqueta="Contraseña" autoComplete="new-password" required minLength={10} maxLength={72} politica {...f.registro('password')} error={f.error('password')} />
      <CampoClave etiqueta="Confirma tu contraseña" autoComplete="new-password" required maxLength={72} {...f.registro('password_confirmation')} error={f.error('password_confirmation')} />
      <div>
        <Casilla
          etiqueta={
            <>
              He leído y acepto el{' '}
              <a href="/legales/politicas-privacidad" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4">
                aviso de privacidad
              </a>
              .
            </>
          }
          aria-invalid={errorTerminos ? true : undefined}
          aria-describedby={errorTerminos ? 'error-terminos' : undefined}
          {...f.registro('terms')}
        />
        {errorTerminos ? (
          <p id="error-terminos" role="alert" className="mt-1 text-sm text-danger-fg">
            {errorTerminos}
          </p>
        ) : null}
      </div>
      <BotonPrincipal guardando={f.guardando}>{f.guardando ? 'Creando…' : 'Crear cuenta'}</BotonPrincipal>
      <EnlaceLogin />
    </form>
  );
}
