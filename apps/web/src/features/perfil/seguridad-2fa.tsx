'use client';

import { Copy, Loader2, ShieldCheck, ShieldOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Campo, CampoClave } from '@/components/shared/ui/campo';
import { Button } from '@/components/ui/button';
import { copiarAlPortapapeles } from '@/lib/panel/whatsapp-plantillas';
import { esquemaClaveActual, esquemaCodigoTotp, esquemaDesactivar2fa } from './esquemas';

type Paso = { tipo: 'reposo' } | { tipo: 'confirmar'; secreto: string; uri: string } | { tipo: 'desactivar' };

function BotonEnvio({ texto, guardando, peligro = false }: { texto: string; guardando: boolean; peligro?: boolean }) {
  return (
    <Button type="submit" variant={peligro ? 'destructive' : 'default'} disabled={guardando}>
      {guardando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {texto}
    </Button>
  );
}

/** Verificación en dos pasos (TOTP): configurar, confirmar con un código, mostrar los códigos de recuperación y desactivar. */
export function Seguridad2fa({ activo }: { activo: boolean }) {
  const [paso, setPaso] = useState<Paso>({ tipo: 'reposo' });
  const [recuperacion, setRecuperacion] = useState<string[] | null>(null);
  const reposo = () => setPaso({ tipo: 'reposo' });

  return (
    <Seccion
      id="titulo-2fa"
      titulo="Verificación en dos pasos (2FA)"
      descripcion="Pide un código temporal (Google Authenticator, Bitwarden, Authy) cada vez que inicias sesión."
      acciones={
        <span className="inline-flex items-center gap-1.5">
          {activo ? <ShieldCheck className="size-4 text-success-fg" aria-hidden="true" /> : <ShieldOff className="size-4 text-muted-foreground" aria-hidden="true" />}
          <EtiquetaTono tono={activo ? 'exito' : 'neutro'} texto={activo ? 'Activa' : 'Inactiva'} />
        </span>
      }
    >
      <div className="space-y-4">
        {recuperacion ? <CodigosRecuperacion codigos={recuperacion} onListo={() => setRecuperacion(null)} /> : null}

        {!activo && paso.tipo === 'reposo' ? <Iniciar onIniciado={(secreto, uri) => setPaso({ tipo: 'confirmar', secreto, uri })} /> : null}
        {paso.tipo === 'confirmar' ? (
          <Confirmar
            secreto={paso.secreto}
            uri={paso.uri}
            onCancelar={reposo}
            onActivado={(codigos) => {
              reposo();
              setRecuperacion(codigos);
            }}
          />
        ) : null}
        {activo && paso.tipo === 'reposo' ? (
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setPaso({ tipo: 'desactivar' })}>
              Desactivar 2FA
            </Button>
          </div>
        ) : null}
        {activo && paso.tipo === 'desactivar' ? (
          <Desactivar
            onCancelar={reposo}
            onHecho={() => {
              reposo();
              setRecuperacion(null);
            }}
          />
        ) : null}
      </div>
    </Seccion>
  );
}

function CodigosRecuperacion({ codigos, onListo }: { codigos: string[]; onListo: () => void }) {
  return (
    <div role="status" className="space-y-3 rounded-control border border-success-border bg-success-bg p-4 text-sm">
      <p className="font-medium text-success-fg">Códigos de recuperación: guárdalos ahora, no volverán a mostrarse.</p>
      <ul aria-label="Códigos de recuperación" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {codigos.map((c) => (
          <li key={c} className="rounded-control border border-success-border bg-card px-2 py-1 text-center font-panel-mono text-xs text-foreground">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <Button variant="outline" onClick={onListo}>
          Listo, los guardé
        </Button>
      </div>
    </div>
  );
}

function Iniciar({ onIniciado }: { onIniciado: (secreto: string, uri: string) => void }) {
  const { ejecutar } = useOperacionPanel();
  const f = useFormularioPanel({
    esquema: esquemaClaveActual,
    valores: { current_password: '' },
    enviar: (d) => ejecutar<{ message: string; data: { secreto: string; uri: string } }>('compartido/perfil/2fa/iniciar', 'POST', d),
    onExito: (r) => onIniciado(r.data.secreto, r.data.uri),
  });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-3">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <CampoClave etiqueta="Contraseña actual para configurar 2FA" required autoComplete="current-password" {...f.registro('current_password')} error={f.error('current_password')} />
      <div className="flex justify-end">
        <BotonEnvio texto="Configurar 2FA" guardando={f.guardando} />
      </div>
    </form>
  );
}

function Confirmar({ secreto, uri, onCancelar, onActivado }: { secreto: string; uri: string; onCancelar: () => void; onActivado: (codigos: string[]) => void }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const f = useFormularioPanel({
    esquema: esquemaCodigoTotp,
    valores: { codigo: '' },
    enviar: (d) => ejecutar<{ message: string; data: { codigos_recuperacion: string[] } }>('compartido/perfil/2fa/confirmar', 'POST', { codigo: d.codigo.trim() }),
    onExito: (r) => {
      onActivado(r.data.codigos_recuperacion);
      mostrar('exito', r.message);
      router.refresh();
    },
  });
  const copiar = async (texto: string, aviso: string) => {
    if (await copiarAlPortapapeles(texto)) mostrar('exito', aviso);
    else mostrar('error', 'No se pudo copiar. Selecciona el texto y cópialo a mano.');
  };

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <div className="space-y-2 rounded-control border border-border bg-muted/50 p-3 text-sm">
        <p className="text-foreground">1. Añade esta clave en tu app autenticadora (TOTP · SHA-1 · 6 dígitos):</p>
        <code className="block rounded-control bg-card px-2 py-1.5 font-panel-mono text-sm font-medium break-all text-foreground">{secreto}</code>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void copiar(secreto, 'Clave copiada.')}>
            <Copy aria-hidden="true" />
            Copiar clave
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => void copiar(uri, 'Enlace otpauth copiado.')}>
            Copiar enlace otpauth://
          </Button>
        </div>
      </div>
      <Campo
        etiqueta="2. Escribe el código de 6 dígitos que genera la app"
        inputMode="numeric"
        filtro="digitos"
        maxLength={6}
        autoComplete="one-time-code"
        required
        {...f.registro('codigo')}
        error={f.error('codigo')}
      />
      <div className="pie-acciones">
        <Button type="button" variant="outline" disabled={f.guardando} onClick={onCancelar}>
          Cancelar
        </Button>
        <BotonEnvio texto="Activar 2FA" guardando={f.guardando} />
      </div>
    </form>
  );
}

function Desactivar({ onCancelar, onHecho }: { onCancelar: () => void; onHecho: () => void }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const f = useFormularioPanel({
    esquema: esquemaDesactivar2fa,
    valores: { current_password: '', codigo: '' },
    enviar: (d) => ejecutar<{ message: string }>('compartido/perfil/2fa/desactivar', 'POST', { current_password: d.current_password, codigo: d.codigo.trim() }),
    onExito: (r) => {
      onHecho();
      mostrar('exito', r.message);
      router.refresh();
    },
  });
  return (
    <form onSubmit={f.enviar} noValidate className="space-y-3">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <CampoClave etiqueta="Contraseña actual" required autoComplete="current-password" {...f.registro('current_password')} error={f.error('current_password')} />
      <Campo etiqueta="Código 2FA o código de recuperación" filtro="codigo_2fa" maxLength={32} autoComplete="one-time-code" required {...f.registro('codigo')} error={f.error('codigo')} />
      <div className="pie-acciones">
        <Button type="button" variant="outline" disabled={f.guardando} onClick={onCancelar}>
          Cancelar
        </Button>
        <BotonEnvio texto="Confirmar desactivación" guardando={f.guardando} peligro />
      </div>
    </form>
  );
}
