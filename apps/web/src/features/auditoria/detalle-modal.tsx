'use client';

import Link from 'next/link';
import { Eye } from 'lucide-react';
import { useState } from 'react';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { ListaDatos } from '@/components/panel/seccion';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { RegistroAuditoria } from '@/features/notificaciones/tipos';
import { formatearDetalleAuditoria, tonoAccion } from './formato-detalle';

export function BotonDetalleAuditoria({
  registro,
  enlace,
}: {
  registro: RegistroAuditoria;
  enlace: string | null;
}) {
  const [abierto, setAbierto] = useState(false);
  const items = formatearDetalleAuditoria(registro.resumen);

  const registroAfectado = registro.modelo_etiqueta ? (
    <span>
      {registro.modelo_etiqueta}
      {registro.modelo_id !== null ? (
        enlace ? (
          <Link
            href={enlace}
            onClick={() => setAbierto(false)}
            className="ml-1.5 font-medium text-primary underline-offset-2 hover:underline"
          >
            #{registro.modelo_id}
          </Link>
        ) : (
          <span className="ml-1.5 font-medium">#{registro.modelo_id}</span>
        )
      ) : null}
    </span>
  ) : (
    '—'
  );

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setAbierto(true)}
        aria-label={`Ver detalle de ${registro.accion_etiqueta}`}
        className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <Eye className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Detalle</span>
      </Button>

      <Dialogo
        abierto={abierto}
        titulo={registro.accion_etiqueta}
        descripcion={`Evento registrado el ${registro.fecha_local}`}
        onCerrar={() => setAbierto(false)}
        ancho="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <EtiquetaTono tono={tonoAccion(registro.accion)} texto={registro.accion_etiqueta} />
            {registro.modelo_etiqueta ? (
              <span className="text-xs text-muted-foreground">{registro.modelo_etiqueta}</span>
            ) : null}
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Información del evento</CardTitle>
            </CardHeader>
            <CardContent>
              <ListaDatos
                filas={[
                  [
                    'Persona',
                    registro.usuario ? (
                      <span>
                        <span className="font-medium text-foreground">{registro.usuario.nombre}</span>
                        <span className="block text-xs text-muted-foreground">{registro.usuario.email}</span>
                      </span>
                    ) : (
                      'Sistema automático'
                    ),
                  ],
                  ['Fecha y hora', registro.fecha_local],
                  ['Registro afectado', registroAfectado],
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Detalle registrado</CardTitle>
            </CardHeader>
            <CardContent>
              {items.length > 0 ? (
                <ListaDatos filas={items.map((item) => [item.etiqueta, item.valor] as const)} />
              ) : (
                <p className="text-sm text-muted-foreground">Sin detalles adicionales registrados para esta acción.</p>
              )}
            </CardContent>
          </Card>

          <div className="pie-acciones flex justify-end gap-2">
            {enlace ? (
              <Button variant="outline" asChild>
                <Link href={enlace} onClick={() => setAbierto(false)}>
                  Ir al registro
                </Link>
              </Button>
            ) : null}
            <Button type="button" onClick={() => setAbierto(false)}>
              Cerrar
            </Button>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
