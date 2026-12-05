'use client';

import { useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { Campo } from '@/components/shared/ui/campo';
import { llamarBff } from '@/lib/panel/cliente';
import { BotonPrincipal, EnlaceAcceso } from './comunes';
import { esquemaRecuperar } from './esquemas';

function Volver() {
  return (
    <p className="text-center text-sm">
      <EnlaceAcceso href="/login">Volver a iniciar sesión</EnlaceAcceso>
    </p>
  );
}

/** Solicitud del enlace de restablecimiento. Laravel responde igual exista o no la cuenta. */
export function FormularioRecuperar() {
  const [enviado, setEnviado] = useState<string | null>(null);
  const f = useFormularioPanel({
    esquema: esquemaRecuperar,
    valores: { email: '' },
    enviar: (d) => llamarBff<{ message: string }>('/api/bff/auth/contrasena/solicitar', { cuerpo: { email: d.email.trim() } }),
    onExito: (r) => setEnviado(r.message),
  });

  if (enviado) {
    return (
      <div className="space-y-5">
        <Alerta tipo="exito">{enviado}</Alerta>
        <p className="text-sm leading-6 text-muted-foreground">El enlace vence en 60 minutos. Si no lo ves, revisa la carpeta de spam.</p>
        <Volver />
      </div>
    );
  }

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-5">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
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
      <BotonPrincipal guardando={f.guardando}>{f.guardando ? 'Enviando…' : 'Enviar enlace'}</BotonPrincipal>
      <Volver />
    </form>
  );
}
