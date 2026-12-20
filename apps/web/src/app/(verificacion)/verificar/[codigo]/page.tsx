import { LogoHorus } from '@/components/panel/logo-horus';
import { FormularioOtroCodigo } from '@/features/verificacion/formulario-otro-codigo';
import { PieVerificacion } from '@/features/verificacion/pie-verificacion';
import { TarjetaCredencial } from '@/features/verificacion/tarjeta-credencial';
import { verificarCertificado } from '@/lib/horus-api';

// Lee Laravel por petición (params + fetch): sin esto `cacheComponents` intenta prerenderizarla y el build falla.
export const instant = false;

/** Un `%` mal formado en la dirección no debe romper la página: se trata como un código que no existe. */
function decodificar(crudo: string): string {
  try {
    return decodeURIComponent(crudo);
  } catch {
    return '';
  }
}

/**
 * Verificación pública de un certificado por código (el del QR del PDF o el del correo). Solo muestra lo que expone la API:
 * iniciales del titular, curso, duración, edición y fecha; nunca DNI ni nombre completo.
 */
export default async function VerificarCertificadoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo: crudo } = await params;
  const codigo = decodificar(crudo);
  const resultado = await verificarCertificado(codigo);

  return (
    <main className="mx-auto w-full max-w-[560px] px-4 pb-12 pt-8 sm:pt-14 print:max-w-none print:pt-0">
      <header className="mb-6 flex flex-col items-center text-center">
        <LogoHorus className="h-12 w-auto" prioridad />
        <p className="mt-3 font-heading text-sm font-bold uppercase tracking-[0.2em] text-[#1b4469]">Horus Group SRL</p>
        <p className="mt-0.5 text-xs text-[#4a5a70]">Verificación oficial de certificados</p>
      </header>

      <TarjetaCredencial resultado={resultado} codigo={codigo} />

      <div className="mt-5 rounded-[14px] border border-[#e2e7ee] bg-white p-5 print:hidden">
        <FormularioOtroCodigo />
      </div>

      <PieVerificacion />
    </main>
  );
}
