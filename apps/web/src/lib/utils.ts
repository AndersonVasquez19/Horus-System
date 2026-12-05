import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * `tailwind-merge` con los tokens propios del panel (`styles/panel.css`). Sin esto, `text-micro` se tomaría por un color
 * y anularía a `text-muted-foreground` (o al revés), y `rounded-card` o `shadow-raised` no reemplazarían a sus pares.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['micro', 'cifra'],
      radius: ['control', 'card', 'panel'],
      shadow: ['card', 'raised'],
    },
  },
});

/** Une clases condicionales y resuelve los conflictos de Tailwind: la última gana. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
