'use client';

import { Copy, Mail, MessageCircle } from 'lucide-react';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Button } from '@/components/ui/button';
import { urlMailto, urlWhatsApp } from '@/lib/panel/contacto';
import { copiarAlPortapapeles } from '@/lib/panel/whatsapp-plantillas';

interface BotonesContactoProps {
  telefono?: string | null;
  email?: string | null;
  mensajeWa?: string;
  asuntoCorreo?: string;
  cuerpoCorreo?: string;
  /** En filas de tabla: textos cortos. */
  compacto?: boolean;
}

/**
 * Contacto rápido visible: WhatsApp con mensaje prellenado, cliente de correo y copiar al portapapeles. Para una fila con
 * poco espacio, el mismo contenido va en un menú (`MenuContacto` de reclamaciones).
 */
export function BotonesContacto({ telefono, email, mensajeWa, asuntoCorreo, cuerpoCorreo, compacto = false }: BotonesContactoProps) {
  const { mostrar } = useAvisos();
  const hrefWa = urlWhatsApp(telefono, mensajeWa);
  const hrefMail = urlMailto(email, asuntoCorreo, cuerpoCorreo);
  const tel = (telefono ?? '').trim();
  const correo = (email ?? '').trim();

  if (!hrefWa && !hrefMail && tel === '' && correo === '') return null;

  const copiar = async (valor: string, aviso: string) => {
    if (await copiarAlPortapapeles(valor)) mostrar('exito', aviso);
    else mostrar('error', 'No se pudo copiar al portapapeles.');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {hrefWa ? (
        <Button variant="outline" size="sm" asChild className="border-success-border bg-success-bg text-success-fg hover:bg-success-border/50 hover:text-success-fg">
          <a href={hrefWa} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" />
            WhatsApp
          </a>
        </Button>
      ) : null}
      {hrefMail ? (
        <Button variant="outline" size="sm" asChild>
          <a href={hrefMail}>
            <Mail aria-hidden="true" />
            Correo
          </a>
        </Button>
      ) : null}
      {tel !== '' ? (
        <Button variant="outline" size="sm" onClick={() => void copiar(tel, 'Teléfono copiado.')}>
          <Copy aria-hidden="true" />
          {compacto ? 'Copiar tel.' : 'Copiar teléfono'}
        </Button>
      ) : null}
      {correo !== '' ? (
        <Button variant="outline" size="sm" onClick={() => void copiar(correo, 'Correo copiado.')}>
          <Copy aria-hidden="true" />
          Copiar correo
        </Button>
      ) : null}
    </div>
  );
}
