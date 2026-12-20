import Link from 'next/link';
import { RotateCw } from 'lucide-react';
import { BotonCopiar } from '@/features/verificacion/boton-copiar';
import { SelloEstado } from '@/features/verificacion/sello-estado';
import { ASPECTO } from '@/features/verificacion/textos';
import { fechaLarga, type DatosCertificado, type ResultadoVerificacion } from '@/lib/verificacion-certificado';

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="border-t border-[#e2e7ee] py-3 first:border-t-0 sm:grid sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-[#5f6e83]">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm font-medium text-[#0f1b2d] sm:mt-0">{valor}</dd>
    </div>
  );
}

function DatosDelCertificado({ datos }: { datos: DatosCertificado }) {
  return (
    <dl className="mt-6 text-left">
      <Dato etiqueta="Titular" valor={datos.titular_abreviado} />
      <Dato etiqueta="Curso" valor={datos.curso} />
      {datos.duracion_horas ? <Dato etiqueta="Duración" valor={`${datos.duracion_horas} horas`} /> : null}
      {datos.edicion ? <Dato etiqueta="Edición" valor={datos.edicion} /> : null}
      <Dato etiqueta="Emitido el" valor={fechaLarga(datos.fecha_emision)} />
    </dl>
  );
}

function BloqueCodigo({ codigo, etiqueta, copiable }: { codigo: string; etiqueta: string; copiable: boolean }) {
  return (
    <div className="mt-6 flex flex-col items-stretch gap-3 rounded-xl border border-[#e2e7ee] bg-[#f8fafc] px-4 py-3 text-left min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
      <div className="min-w-0">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[#5f6e83]">{etiqueta}</p>
        <p className="mt-1 break-words font-mono text-base font-bold tracking-[0.04em] text-[#273c5a] sm:text-lg sm:tracking-[0.06em]">{codigo}</p>
      </div>
      {copiable ? <BotonCopiar texto={codigo} /> : null}
    </div>
  );
}

/** Ayuda según el estado: qué hacer cuando el certificado no es válido o no se pudo consultar. */
function Ayuda({ resultado, codigo }: { resultado: ResultadoVerificacion; codigo: string }) {
  if (resultado.estado === 'anulado') {
    return <p className="mt-5 text-sm leading-6 text-[#4a5a70]">Si tienes dudas sobre esta anulación, comunícate con Horus Group con el código de arriba.</p>;
  }
  if (resultado.estado === 'no_encontrado') {
    return (
      <ul className="mt-5 list-disc space-y-1.5 pl-5 text-left text-sm leading-6 text-[#4a5a70]">
        <li>
          El código tiene el formato <span className="font-mono font-semibold">HORUS-AAAA-NNNN</span>.
        </li>
        <li>Revisa que esté completo y que no confundas el número 0 con la letra O.</li>
        <li>Si lo copiaste de un documento impreso, pide al titular el PDF original.</li>
      </ul>
    );
  }
  if (resultado.estado === 'no_disponible') {
    return (
      <div className="mt-5 print:hidden">
        <Link
          href={`/verificar/${encodeURIComponent(codigo)}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1b4469] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#133354]"
        >
          <RotateCw className="size-4" aria-hidden="true" />
          Reintentar
        </Link>
      </div>
    );
  }
  return <p className="mt-5 text-xs leading-5 text-[#5f6e83]">Por privacidad solo se muestran las iniciales del titular.</p>;
}

/** Credencial con el resultado de la verificación. El resultado se anuncia solo (`role="status"`). */
export function TarjetaCredencial({ resultado, codigo }: { resultado: ResultadoVerificacion; codigo: string }) {
  const aspecto = ASPECTO[resultado.estado];
  const datos = resultado.estado === 'valido' || resultado.estado === 'anulado' ? resultado.datos : null;
  const codigoMostrado = datos?.codigo ?? codigo;
  const mostrarCodigo = codigoMostrado !== '';

  return (
    <section
      role="status"
      aria-labelledby="titulo-verificacion"
      className="overflow-hidden rounded-[14px] border border-[#e2e7ee] bg-white shadow-[0_1px_2px_rgba(15,27,45,0.06),0_18px_40px_-24px_rgba(15,27,45,0.35)] print:shadow-none"
    >
      <div aria-hidden="true" className={`h-1.5 ${aspecto.tono.filete}`} />
      <div className="px-5 pb-7 pt-7 text-center sm:px-9 sm:pt-9">
        <SelloEstado estado={resultado.estado} />
        <h1 id="titulo-verificacion" className={`mt-5 font-heading text-2xl font-bold tracking-tight sm:text-[1.75rem] ${aspecto.tono.texto}`}>
          {aspecto.titulo}
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#4a5a70]">{aspecto.subtitulo}</p>

        {mostrarCodigo ? (
          <BloqueCodigo
            codigo={codigoMostrado}
            etiqueta={resultado.estado === 'no_encontrado' ? 'Código consultado' : 'Código del certificado'}
            copiable={datos !== null}
          />
        ) : null}
        {datos !== null ? <DatosDelCertificado datos={datos} /> : null}
        <Ayuda resultado={resultado} codigo={codigo} />
      </div>
    </section>
  );
}
