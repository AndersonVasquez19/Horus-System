import type { Metadata } from 'next';
import Link from 'next/link';
import { CLASE_BOTON_PRIMARIO, CLASE_ENLACE, EstadoError } from '@/components/error/estado-error';
import { DocumentoSitio } from '@/components/layout/documento-sitio';

/*
 * 404 de las direcciones que no existen. La app tiene varias raíces (sitio, panel, acceso), así que Next no tiene un
 * layout común con el que componerlo: este archivo pone su propio documento, igual al de la web pública
 * (`experimental.globalNotFound` en next.config.ts). Las rutas que llaman a `notFound()` usan su `not-found.tsx`.
 */
export const metadata: Metadata = { title: 'Página no encontrada | Horus Group', robots: { index: false, follow: false } };

export default function GlobalNotFound() {
  return (
    <DocumentoSitio>
      <EstadoError codigo="404" titulo="No encontramos esta página" texto="La dirección no existe o el contenido ya no está disponible.">
        <Link href="/" className={CLASE_BOTON_PRIMARIO}>
          Ir al inicio
        </Link>
        <Link href="/contactos" className={CLASE_ENLACE}>
          Contactar a Horus
        </Link>
      </EstadoError>
    </DocumentoSitio>
  );
}
