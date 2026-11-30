import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';

/** Avisos y esperas del chat: lo que no es una respuesta normal se distingue a simple vista. */

/** `contingencia`: respuesta de respaldo del servidor. `error` y `limite`: la consulta no obtuvo respuesta. */
export type TipoAviso = 'contingencia' | 'error' | 'limite';

const TITULOS: Record<TipoAviso, string> = {
  contingencia: 'Aviso',
  error: 'No se pudo responder',
  limite: 'Espera un momento',
};

export function AvisoChat({ tipo, children }: { tipo: TipoAviso; children: React.ReactNode }) {
  const Icono = tipo === 'error' ? AlertTriangle : Info;
  return (
    <div className={`hc-notice hc-notice-${tipo}`}>
      <p className="hc-notice-title">
        <Icono className="w-4 h-4 shrink-0" aria-hidden="true" />
        {TITULOS[tipo]}
      </p>
      {children}
    </div>
  );
}

/** Reintentar; tras un límite de consultas espera los segundos que indicó el servidor. */
export function BotonReintentar({ esperaSegundos = 0, ocupado, alReintentar }: { esperaSegundos?: number; ocupado: boolean; alReintentar: () => void }) {
  const [restan, setRestan] = useState(esperaSegundos);
  const esperando = restan > 0;

  useEffect(() => {
    if (!esperando) return;
    const reloj = setInterval(() => setRestan((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(reloj);
  }, [esperando]);

  return (
    <button type="button" className="hc-action" onClick={alReintentar} disabled={ocupado || esperando}>
      <span>{esperando ? `Reintentar en ${restan} s` : 'Reintentar'}</span>
    </button>
  );
}

/** Tiempo a partir del cual la espera se menciona, para que no parezca detenida. */
const ESPERA_LARGA_MS = 4000;

/** Se monta solo mientras se espera, así que el reloj empieza con cada consulta. */
export function IndicadorBusqueda() {
  const [tarda, setTarda] = useState(false);

  useEffect(() => {
    const reloj = setTimeout(() => setTarda(true), ESPERA_LARGA_MS);
    return () => clearTimeout(reloj);
  }, []);

  return (
    <div className="hc-thinking" role="status">
      <span className="hc-thinking-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>{tarda ? 'Sigo buscando…' : 'Buscando…'}</span>
    </div>
  );
}
