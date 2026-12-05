'use client';

import { useRouter } from 'next/navigation';
import { useState, type ComponentType } from 'react';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ExpedienteReclamacion, MetaExpediente } from '@/features/notificaciones/tipos';
import {
  FormularioAceptacion,
  FormularioNota,
  FormularioPropuesta,
  FormularioRechazo,
  FormularioRespuesta,
  FormularioResponsable,
  FormularioTipo,
  type PropsFormulario,
} from './formularios';
import { operacionesDe, type ModoGestion, type OperacionGestion } from './operaciones';

const OPERACIONES: Record<OperacionGestion, { etiqueta: string; Formulario: ComponentType<PropsFormulario> }> = {
  responsable: { etiqueta: 'Responsable', Formulario: FormularioResponsable },
  tipo: { etiqueta: 'Tipo', Formulario: FormularioTipo },
  nota: { etiqueta: 'Nota interna', Formulario: FormularioNota },
  respuesta: { etiqueta: 'Respuesta formal', Formulario: FormularioRespuesta },
  propuesta: { etiqueta: 'Propuesta', Formulario: FormularioPropuesta },
  rechazo: { etiqueta: 'Rechazo', Formulario: FormularioRechazo },
  aceptacion: { etiqueta: 'Aceptación', Formulario: FormularioAceptacion },
};

/**
 * Gestión del caso. Laravel indica en `meta.operaciones` las que admiten el permiso y el estado, y vuelve a comprobarlas
 * al ejecutar. Cada operación es su propio formulario (zod); con varias, se eligen con pestañas accesibles.
 */
export function GestionReclamacion({ expediente, meta, modo }: { expediente: ExpedienteReclamacion; meta: MetaExpediente; modo: ModoGestion }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const permitidas = operacionesDe(meta, modo);
  const [activa, setActiva] = useState<OperacionGestion | undefined>(permitidas[0]);
  // Tras guardar, el formulario se monta de nuevo (vacío) con los datos releídos.
  const [version, setVersion] = useState(0);

  if (permitidas.length === 0) {
    if (modo === 'resolucion' && expediente.estado !== 'abierto') {
      return (
        <p className="text-sm text-muted-foreground">
          Este expediente está cerrado ({expediente.estado === 'concluido_por_acuerdo' ? 'concluido por acuerdo' : 'respondido'}) y no admite nuevas respuestas.
        </p>
      );
    }
    return null;
  }

  const hecho = (mensaje: string) => {
    mostrar('exito', mensaje);
    setVersion((v) => v + 1);
    router.refresh();
  };

  const formulario = (op: OperacionGestion) => {
    const { Formulario } = OPERACIONES[op];
    return <Formulario key={`${op}-${version}`} expediente={expediente} meta={meta} onHecho={hecho} />;
  };

  if (permitidas.length === 1) return formulario(permitidas[0]!);

  return (
    <Tabs value={activa} onValueChange={(v) => setActiva(v as OperacionGestion)} className="gap-4">
      <TabsList aria-label={modo === 'triage' ? 'Operaciones internas' : 'Operaciones de resolución'} className="h-auto w-full flex-wrap justify-start">
        {permitidas.map((op) => (
          <TabsTrigger key={op} value={op} className="h-8 flex-none px-3">
            {OPERACIONES[op].etiqueta}
          </TabsTrigger>
        ))}
      </TabsList>
      {permitidas.map((op) => (
        <TabsContent key={op} value={op}>
          {formulario(op)}
        </TabsContent>
      ))}
    </Tabs>
  );
}
