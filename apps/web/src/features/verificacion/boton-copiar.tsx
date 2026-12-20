'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Copia el código del certificado. Si el navegador no permite el portapapeles, no hace nada (el código sigue visible). */
export function BotonCopiar({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copiar()}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#cbd4df] bg-white px-3 text-xs font-semibold text-[#1b4469] transition-colors hover:bg-[#eef2f7] print:hidden"
    >
      {copiado ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      <span aria-live="polite">{copiado ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}
