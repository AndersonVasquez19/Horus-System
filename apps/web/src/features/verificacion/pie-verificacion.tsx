import { Mail, MessageCircle } from 'lucide-react';
import { CONTACT_INFO } from '@/data/contactos';

/** Contacto de Horus Group y regreso discreto al sitio. */
export function PieVerificacion() {
  return (
    <footer className="mt-8 text-center text-sm text-[#4a5a70] print:mt-4">
      <p className="font-semibold text-[#0f1b2d]">¿Dudas sobre un certificado?</p>
      <p className="mt-1">Escríbenos y lo revisamos contigo.</p>
      <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
        <li>
          <a href={CONTACT_INFO.socials.whatsapp} className="inline-flex min-h-11 items-center gap-2 font-medium text-[#1b4469] underline underline-offset-2">
            <MessageCircle className="size-4" aria-hidden="true" />
            {CONTACT_INFO.phone}
          </a>
        </li>
        <li>
          <a href={`mailto:${CONTACT_INFO.email}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-[#1b4469] underline underline-offset-2">
            <Mail className="size-4" aria-hidden="true" />
            {CONTACT_INFO.email}
          </a>
        </li>
      </ul>
      <p className="mt-4 text-xs text-[#5f6e83]">
        {CONTACT_INFO.name} ·{' '}
        <a href="https://horusgroupsrl.com" className="underline underline-offset-2 print:no-underline">
          horusgroupsrl.com
        </a>
      </p>
    </footer>
  );
}
