import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EncabezadoAcceso } from '@/features/acceso/marco';
import { FormularioRegistro } from '@/features/acceso/registro';
import { ComprobarSesionActiva } from '../comprobar-sesion-activa';

export const metadata: Metadata = { title: 'Crear cuenta' };

export default function RegistroPage() {
  return (
    <>
      <Suspense fallback={null}>
        <ComprobarSesionActiva />
      </Suspense>
      <EncabezadoAcceso titulo="Crea tu cuenta" descripcion="Tu cuenta empieza sin acceso al panel hasta que un administrador la habilite." />
      <FormularioRegistro />
    </>
  );
}
