'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Seccion } from '@/components/panel/seccion';
import { useAdvertirCambios } from '@/components/shared/use-advertir-cambios';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Campo } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import { Button } from '@/components/ui/button';
import type { PreferenciasNotificacion } from '@/features/notificaciones/tipos';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { cuerpoPreferencias, esquemaPreferencias, PREFERENCIAS_POR_DEFECTO, type DatosPreferencias } from './esquemas';

const CANALES = [
  ['interno', 'Campana del panel'],
  ['email', 'Correo electrónico'],
  ['whatsapp', 'WhatsApp'],
] as const;

const EVENTOS = [
  ['recordatorio_cuotas', 'Cuotas por vencer o vencidas'],
  ['recordatorio_sesiones', 'Lista de espera con cupo'],
  ['recordatorio_reclamaciones', RECLAMACIONES_EN_PANEL ? 'Plazos y mensajes de reclamaciones' : 'Mensajes de contacto sin atender'],
  ['alerta_accesos', 'Alertas de intentos de acceso'],
] as const;

const CLASE_LEYENDA = 'mb-1 text-sm font-medium text-foreground';

/** Canales y eventos de aviso, con el consentimiento expreso que exige la Ley N.º 29733 para WhatsApp. */
export function PreferenciasPerfil({ telefono, preferencias }: { telefono?: string | null; preferencias?: PreferenciasNotificacion }) {
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const inicial: DatosPreferencias = { telefono: telefono ?? '', ...(preferencias ?? PREFERENCIAS_POR_DEFECTO) };

  const f = useFormularioPanel({
    esquema: esquemaPreferencias,
    valores: inicial,
    enviar: (d) => ejecutar<{ message?: string }>('compartido/perfil/preferencias', 'PUT', cuerpoPreferencias(d)),
    onExito: (r) => {
      f.form.reset(f.form.getValues());
      mostrar('exito', r.message ?? 'Preferencias guardadas.');
      router.refresh();
    },
  });
  const whatsapp = f.form.watch('whatsapp');
  useAdvertirCambios(f.form.formState.isDirty && !f.guardando);

  return (
    <Seccion
      id="titulo-preferencias"
      titulo="Preferencias de notificación"
      descripcion="Por qué canales y eventos recibes avisos. Los canales externos solo envían cuando la institución los habilita."
    >
      <form onSubmit={f.enviar} noValidate className="space-y-5">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <Campo
          etiqueta="Teléfono móvil (opcional, para WhatsApp)"
          type="tel"
          inputMode="tel"
          filtro="telefono_peru"
          placeholder="+51 999 000 111"
          ayuda="Celular peruano de 9 dígitos que empieza por 9 (acepta el prefijo +51)."
          maxLength={16}
          {...f.registro('telefono')}
          error={f.error('telefono')}
        />

        <fieldset>
          <legend className={CLASE_LEYENDA}>Canales</legend>
          <div className="grid gap-x-4 sm:grid-cols-3">
            {CANALES.map(([clave, texto]) => (
              <Casilla key={clave} etiqueta={texto} {...f.registro(clave)} />
            ))}
          </div>
        </fieldset>

        {whatsapp ? (
          <div className="rounded-control border border-warning-border bg-warning-bg p-3">
            <Casilla
              etiqueta="Autorizo recibir recordatorios académicos y operativos por WhatsApp conforme a la Ley N.º 29733 de Protección de Datos Personales."
              aria-invalid={f.error('whatsapp_consentimiento') ? true : undefined}
              aria-describedby={f.error('whatsapp_consentimiento') ? 'error-consentimiento' : undefined}
              {...f.registro('whatsapp_consentimiento')}
            />
            {f.error('whatsapp_consentimiento') ? (
              <p id="error-consentimiento" role="alert" className="mt-1 text-sm text-danger-fg">
                {f.error('whatsapp_consentimiento')}
              </p>
            ) : null}
          </div>
        ) : null}

        <fieldset>
          <legend className={CLASE_LEYENDA}>Eventos</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {EVENTOS.map(([clave, texto]) => (
              <Casilla key={clave} etiqueta={texto} {...f.registro(clave)} />
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end border-t border-border pt-4">
          <Button type="submit" disabled={f.guardando}>
            {f.guardando ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Guardar preferencias
          </Button>
        </div>
      </form>
    </Seccion>
  );
}
