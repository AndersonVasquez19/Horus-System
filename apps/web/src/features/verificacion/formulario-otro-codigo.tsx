'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { PATRON_CODIGO_CERTIFICADO, normalizarCodigo } from '@/lib/verificacion-certificado';

/** «Verificar otro código»: normaliza (mayúsculas, sin espacios), valida el formato y navega a `/verificar/{código}`. */
export function FormularioOtroCodigo() {
  const router = useRouter();
  const idCampo = useId();
  const idError = useId();
  const [valor, setValor] = useState('');
  const [error, setError] = useState<string | null>(null);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const codigo = normalizarCodigo(valor);
    if (!PATRON_CODIGO_CERTIFICADO.test(codigo)) {
      setError('Escribe el código completo, por ejemplo HORUS-2026-0001.');
      return;
    }
    setError(null);
    router.push(`/verificar/${encodeURIComponent(codigo)}`);
  }

  return (
    <form onSubmit={enviar} noValidate className="print:hidden">
      <label htmlFor={idCampo} className="text-sm font-semibold text-[#0f1b2d]">
        Verificar otro código
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={idCampo}
          type="text"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="HORUS-2026-0001"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? idError : undefined}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#8792a3] bg-white px-3 font-mono text-sm uppercase text-[#0f1b2d] placeholder:normal-case placeholder:text-[#5f6e83]"
        />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1b4469] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#133354]"
        >
          <Search className="size-4" aria-hidden="true" />
          Verificar
        </button>
      </div>
      {error !== null ? (
        <p id={idError} role="alert" className="mt-2 text-sm text-[#a8251a]">
          {error}
        </p>
      ) : null}
    </form>
  );
}
