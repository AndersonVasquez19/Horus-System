'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArchivo, CampoSeleccion } from '@/components/shared/ui/campo';
import { Casilla } from '@/components/shared/ui/casilla';
import type { ImagenRepetida, ObligacionDetalle } from '@/features/academico/tipos';
import { ACEPTA_CAPTURA, normalizarImporte, validarCaptura } from '@/lib/panel/captura';
import { aCentimos, deCentimos, hoyLima, moneda } from '@/lib/panel/formato';
import { ESPERA_BUSQUEDA_MS, FECHA_MINIMA, LONGITUD, METODOS_PAGO_RESPALDO, requiereCaptura } from '@/lib/panel/reglas';
import { esquemaPago } from './esquemas';

type RespuestaRegistro = { message: string; transaccion?: string; data: ObligacionDetalle };

/** Lo que aún se puede cobrar: el saldo menos lo que ya espera confirmación. */
export function saldoDisponibleCentimos(o: ObligacionDetalle): number {
  return Math.max(0, aCentimos(o.saldo) - aCentimos(o.pendiente_confirmar));
}

/**
 * Registrar un pago en tres pasos: crear la transacción (con clave de idempotencia), adjuntar la captura y, si quien
 * registra puede, confirmarlo. Si un paso posterior falla, la transacción ya creada se conserva y el reintento no la
 * duplica.
 */
export function FormularioPago({
  obligacion: o,
  puedeConfirmar,
  onOcupado,
  onCerrar,
}: {
  obligacion: ObligacionDetalle;
  puedeConfirmar: boolean;
  onOcupado: (b: boolean) => void;
  onCerrar: () => void;
}) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, subir } = useOperacionPanel();
  const [metodos, setMetodos] = useState(METODOS_PAGO_RESPALDO);
  const [confirmar, setConfirmar] = useState(false);
  const [captura, setCaptura] = useState<File | null>(null);
  const [errorCaptura, setErrorCaptura] = useState<string | null>(null);
  const [alertaReferencia, setAlertaReferencia] = useState<string | null>(null);
  // Una intención = una clave: solo se regenera si el paso 1 falla con 422/409 antes de haber creado la transacción.
  const claveIntento = useRef(crypto.randomUUID());
  const txCreadaRef = useRef<string | null>(null);
  const capturaRepetidaRef = useRef(false);
  const disponible = saldoDisponibleCentimos(o);

  const f = useFormularioPanel({
    esquema: esquemaPago,
    valores: { metodo: 'yape', monto: '', fecha_pago: hoyLima(), referencia: '' },
    onOcupado,
    enviar: async (d) => {
      setErrorCaptura(null);
      capturaRepetidaRef.current = false;
      if (aCentimos(d.monto) > disponible) {
        return {
          ok: false as const,
          estado: 422,
          error: { message: 'Revisa los campos marcados.', code: 'validacion', errors: { monto: [`El importe excede el saldo disponible (${moneda(deCentimos(disponible))}).`] } },
        };
      }
      const problema = validarCaptura(captura, requiereCaptura(d.metodo));
      if (problema) {
        setErrorCaptura(problema);
        return { ok: false as const, estado: 422, error: { message: problema, code: 'captura' } };
      }

      // Paso 1: la transacción (solo si un intento anterior no la creó ya).
      let txId = txCreadaRef.current;
      let registro: { ok: true; estado: number; datos: RespuestaRegistro } | null = null;
      if (txId === null) {
        const res = await ejecutar<RespuestaRegistro>(`academico/pagos/obligaciones/${o.identificador}/pagos`, 'POST', {
          metodo: d.metodo,
          monto: d.monto,
          fecha_pago: d.fecha_pago,
          referencia: d.referencia === '' ? null : d.referencia,
          _clave: claveIntento.current,
        });
        if (!res.ok) {
          if (res.estado === 422 || res.estado === 409) claveIntento.current = crypto.randomUUID();
          return res;
        }
        registro = res;
        txId = res.datos.transaccion ?? [...res.datos.data.transacciones].reverse().find((t) => t.tipo === 'pago' && t.estado === 'pendiente')?.identificador ?? null;
        if (txId) txCreadaRef.current = txId;
      }
      const exito = (message: string) => registro ?? { ok: true as const, estado: 200, datos: { message, data: o } };
      if (!txId) return exito('El pago se registró correctamente.');

      // Paso 2: la captura.
      if (captura !== null) {
        const formulario = new FormData();
        formulario.append('imagen', captura);
        const subida = await subir<{ message: string; advertencias?: { imagen_repetida?: ImagenRepetida | null } }>(`academico/pagos/transacciones/${txId}/comprobante`, formulario);
        if (!subida.ok) {
          router.refresh();
          return {
            ok: false as const,
            estado: subida.estado,
            error: { message: `El pago se registró, pero no se pudo adjuntar la captura: ${subida.error.message} Corrige el archivo y reintenta o adjúntala desde la lista.`, code: 'captura' },
          };
        }
        if (subida.datos.advertencias?.imagen_repetida) {
          capturaRepetidaRef.current = true;
          return exito('Pago registrado con aviso.');
        }
      }

      // Paso 3: la confirmación inmediata (solo administración).
      if (confirmar && puedeConfirmar) {
        const confirmacion = await ejecutar<{ message: string }>(`academico/pagos/transacciones/${txId}/confirmar`, 'POST', {});
        if (!confirmacion.ok) {
          router.refresh();
          return { ok: false as const, estado: confirmacion.estado, error: { message: `El pago se registró, pero no se pudo confirmar: ${confirmacion.error.message}`, code: 'confirmacion' } };
        }
      }
      return exito('El pago se registró correctamente.');
    },
    onExito: (r) => {
      onCerrar();
      if (capturaRepetidaRef.current) mostrar('aviso', 'El pago quedó por confirmar porque esta captura ya se usó en otra matrícula. Revísalo antes de confirmar.');
      else mostrar('exito', r.message);
      router.refresh();
    },
  });

  const capturaObligatoria = requiereCaptura(f.form.watch('metodo') ?? 'yape');
  const referencia = (f.form.watch('referencia') ?? '').trim();
  const buscaDuplicado = referencia.length >= LONGITUD.referenciaPago.min;

  // Aviso (no bloquea) si el código de operación ya se registró en otro pago.
  useEffect(() => {
    if (!buscaDuplicado) return;
    let cancelado = false;
    const temporizador = setTimeout(async () => {
      const r = await ejecutar<{ data: { duplicada: boolean; coincidencias: { matricula_id: number; fecha_pago: string }[] } }>(
        `academico/pagos/verificar-referencia?referencia=${encodeURIComponent(referencia)}`,
        'GET',
      );
      if (cancelado) return;
      if (r.ok && r.datos.data.duplicada) {
        const primera = r.datos.data.coincidencias[0];
        setAlertaReferencia(
          primera
            ? `Advertencia: este código de operación ya se registró en la matrícula #${primera.matricula_id} (${primera.fecha_pago}).`
            : 'Advertencia: este código de operación ya fue registrado anteriormente.',
        );
      } else {
        setAlertaReferencia(null);
      }
    }, ESPERA_BUSQUEDA_MS);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [ejecutar, referencia, buscaDuplicado]);

  // Los métodos vienen de la API; mientras tanto se usan los de respaldo.
  useEffect(() => {
    let activo = true;
    void ejecutar<{ data: { codigo: string; nombre: string }[] }>('academico/pagos/metodos').then((r) => {
      if (!activo || !r.ok || r.datos.data.length === 0) return;
      setMetodos(r.datos.data);
      if (!r.datos.data.some((m) => m.codigo === f.form.getValues('metodo'))) f.form.setValue('metodo', r.datos.data[0].codigo);
    });
    return () => {
      activo = false;
    };
  }, [ejecutar, f.form]);

  return (
    <form onSubmit={f.enviar} noValidate className="space-y-4">
      {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Importe (S/)"
          type="text"
          inputMode="decimal"
          filtro="decimal"
          maxLength={12}
          required
          ayuda="Puedes escribir coma o punto: 25,50"
          {...f.registro('monto', { setValueAs: normalizarImporte })}
          error={f.error('monto')}
        />
        <Campo etiqueta="Fecha del pago" type="date" min={FECHA_MINIMA} max={hoyLima()} required {...f.registro('fecha_pago')} error={f.error('fecha_pago')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSeleccion etiqueta="Método de pago" {...f.registro('metodo')} error={f.error('metodo')} opciones={Object.fromEntries(metodos.map((m) => [m.codigo, m.nombre]))} />
        <Campo etiqueta="Código de operación (opcional)" maxLength={LONGITUD.referenciaPago.max} {...f.registro('referencia')} error={f.error('referencia')} />
      </div>
      {buscaDuplicado && alertaReferencia ? <Alerta tipo="aviso">{alertaReferencia}</Alerta> : null}
      <CampoArchivo
        etiqueta={capturaObligatoria ? 'Comprobante de pago (obligatorio)' : 'Comprobante de pago (opcional)'}
        requerido={capturaObligatoria}
        accept={ACEPTA_CAPTURA}
        onArchivo={(archivo) => {
          setCaptura(archivo);
          setErrorCaptura(null);
        }}
        error={errorCaptura ?? undefined}
        ayuda={capturaObligatoria ? 'JPG, PNG, WebP o PDF de hasta 3 MB. Obligatorio para Yape y Plin.' : 'JPG, PNG, WebP o PDF de hasta 3 MB (opcional).'}
      />
      {puedeConfirmar ? (
        <Casilla etiqueta="Confirmar el pago ahora" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} />
      ) : (
        <p className="text-xs text-muted-foreground">El pago quedará «por confirmar» hasta que lo confirme otra persona autorizada.</p>
      )}
      <div className="pie-acciones">
        <Boton variante="secundario" onClick={onCerrar} disabled={f.guardando}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={f.guardando}>
          Registrar
        </Boton>
      </div>
    </form>
  );
}
