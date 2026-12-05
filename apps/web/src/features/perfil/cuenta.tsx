'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { useAdvertirCambios } from '@/components/shared/use-advertir-cambios';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Campo, CampoClave } from '@/components/shared/ui/campo';
import { Button } from '@/components/ui/button';
import type { PerfilPropio } from '@/features/notificaciones/tipos';
import { etiqueta } from '@/lib/panel/formato';
import { ROL_ADMIN } from '@/lib/panel/reglas';
import { cambiaCredenciales, crearEsquemaCuenta, cuerpoCuenta, type DatosCuenta } from './esquemas';

/**
 * Datos de la cuenta. La contraseña actual aparece solo al cambiar el correo o la contraseña (Laravel la exige igual).
 * Tras cambiar la contraseña Laravel cierra las demás sesiones y renueva la actual.
 */
export function CuentaPerfil({ perfil }: { perfil: PerfilPropio }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const esquema = useMemo(() => crearEsquemaCuenta(perfil.email), [perfil.email]);
  const inicial: DatosCuenta = { name: perfil.nombre, email: perfil.email, password: '', password_confirmation: '', current_password: '' };

  const f = useFormularioPanel({
    esquema,
    valores: inicial,
    enviar: (d) => ejecutar<{ message?: string }>('compartido/perfil', 'PUT', cuerpoCuenta(d)),
    onExito: (r) => {
      const { name, email } = f.form.getValues();
      f.form.reset({ name: name.trim(), email: email.trim(), password: '', password_confirmation: '', current_password: '' });
      mostrar('exito', r.message ?? 'Tu perfil se actualizó correctamente.');
      router.refresh();
    },
  });
  const [email, password] = f.form.watch(['email', 'password']);
  const pideActual = cambiaCredenciales({ email, password }, perfil.email);
  useAdvertirCambios(f.form.formState.isDirty && !f.guardando);

  return (
    <Seccion
      id="titulo-cuenta"
      titulo="Datos de la cuenta"
      acciones={
        perfil.roles.length > 0 ? (
          <span className="flex flex-wrap gap-1.5" aria-label="Roles asignados">
            {perfil.roles.map((r) => (
              <EtiquetaTono key={r} tono={r === ROL_ADMIN ? 'info' : 'neutro'} texto={etiqueta('rol', r)} />
            ))}
          </span>
        ) : undefined
      }
    >
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre" filtro="letras" required maxLength={120} autoComplete="name" {...f.registro('name')} error={f.error('name')} />
          <Campo etiqueta="Correo electrónico" type="email" inputMode="email" required maxLength={255} autoComplete="email" {...f.registro('email')} error={f.error('email')} />
          <CampoClave etiqueta="Nueva contraseña (opcional)" politica maxLength={72} autoComplete="new-password" {...f.registro('password')} error={f.error('password')} />
          <CampoClave etiqueta="Confirmar nueva contraseña" maxLength={72} autoComplete="new-password" {...f.registro('password_confirmation')} error={f.error('password_confirmation')} />
          {pideActual ? (
            <CampoClave
              etiqueta="Contraseña actual"
              required
              maxLength={1024}
              ayuda="Obligatoria para cambiar el correo o la contraseña."
              autoComplete="current-password"
              className="sm:col-span-2"
              {...f.registro('current_password', { shouldUnregister: true })}
              error={f.error('current_password')}
            />
          ) : null}
        </div>
        <div className="flex justify-end border-t border-border pt-4">
          <Button type="submit" disabled={f.guardando}>
            {f.guardando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Guardar cambios
          </Button>
        </div>
      </form>
    </Seccion>
  );
}
