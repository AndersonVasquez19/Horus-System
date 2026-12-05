'use client';

import { Check, Copy, Mail, MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copiarAlPortapapeles, enlaceWaMe } from '@/lib/panel/whatsapp-plantillas';

/** Botón para copiar un dato (teléfono, correo, código) junto al texto. Confirma con un visto durante un momento. */
export function BotonCopiarDato({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const temporizador = setTimeout(() => setCopiado(false), 1600);
    return () => clearTimeout(temporizador);
  }, [copiado]);

  return (
    <Button
      variant="outline"
      size="icon-sm"
      title={copiado ? 'Copiado' : etiqueta}
      aria-label={copiado ? 'Copiado' : etiqueta}
      onClick={() => void copiarAlPortapapeles(valor).then(setCopiado)}
      className="size-7 text-muted-foreground hover:text-primary"
    >
      {copiado ? <Check className="size-3.5 text-success-fg" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
    </Button>
  );
}

/** Teléfono con copiar y acceso directo a WhatsApp. */
export function CeldaTelefono({ telefono, mensajeWa }: { telefono: string | null | undefined; mensajeWa?: string }) {
  if (!telefono) return <span className="text-muted-foreground">—</span>;
  const wa = enlaceWaMe(telefono, mensajeWa ?? '');

  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="font-panel-mono text-xs text-foreground tabular">{telefono}</span>
      <BotonCopiarDato valor={telefono} etiqueta={`Copiar teléfono ${telefono}`} />
      {wa ? (
        <Button variant="outline" size="icon-sm" asChild className="size-7 border-success-border bg-success-bg text-success-fg hover:bg-success-border/50 hover:text-success-fg">
          <a href={wa} target="_blank" rel="noopener noreferrer" title="Contactar por WhatsApp" aria-label={`Contactar por WhatsApp al ${telefono}`}>
            <MessageCircle className="size-3.5" aria-hidden="true" />
          </a>
        </Button>
      ) : null}
    </div>
  );
}

/** Correo con copiar y, si se pide, enlace `mailto:`. */
export function CeldaCorreo({ email, conMailto = false }: { email: string | null | undefined; conMailto?: boolean }) {
  if (!email) return <span className="text-muted-foreground">—</span>;

  return (
    <div className="inline-flex max-w-[230px] items-center gap-1.5">
      <span className="truncate text-xs text-muted-foreground" title={email}>
        {email}
      </span>
      <BotonCopiarDato valor={email} etiqueta={`Copiar correo ${email}`} />
      {conMailto ? (
        <Button variant="outline" size="icon-sm" asChild className="size-7 text-muted-foreground hover:text-primary">
          <a href={`mailto:${email}`} title={`Enviar correo a ${email}`} aria-label={`Enviar correo a ${email}`}>
            <Mail className="size-3.5" aria-hidden="true" />
          </a>
        </Button>
      ) : null}
    </div>
  );
}
