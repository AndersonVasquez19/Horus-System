import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EnlaceAcceso } from '@/features/acceso/comunes';
import { FormularioLogin } from '@/features/acceso/login';
import { EncabezadoAcceso } from '@/features/acceso/marco';
import { ComprobarSesionActiva } from '../comprobar-sesion-activa';

export const metadata: Metadata = { title: 'Iniciar sesión' };

async function ComprobarSesionLogin({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  return <ComprobarSesionActiva next={next} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <>
      <Suspense fallback={null}>
        <ComprobarSesionLogin searchParams={searchParams} />
      </Suspense>
      <EncabezadoAcceso titulo="Inicia sesión" descripcion="Ingresa con tu correo registrado y tu contraseña." />
      <Suspense fallback={null}>
        <FormularioLogin />
      </Suspense>
      <p className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
        ¿Aún no tienes cuenta? <EnlaceAcceso href="/registro">Crea una</EnlaceAcceso>
      </p>
    </>
  );
}
