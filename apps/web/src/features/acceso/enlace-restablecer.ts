/**
 * Token y correo del enlace de restablecimiento. Llegan en el fragmento (#), que no viaja al servidor; se guardan en
 * `sessionStorage` (solo esta pestaña) para tolerar una recarga y se retiran de la barra de direcciones.
 */
export interface EnlaceRestablecer {
  token: string;
  email: string;
}

const CLAVE = 'horus:restablecer-enlace';

export function olvidarEnlace(): void {
  try {
    window.sessionStorage.removeItem(CLAVE);
  } catch {
    // sessionStorage puede no estar disponible (navegación privada estricta).
  }
}

export function leerEnlace(): EnlaceRestablecer | null {
  const parametros = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const token = parametros.get('token') ?? '';
  const email = parametros.get('email') ?? '';
  if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);

  if (token && email) {
    try {
      window.sessionStorage.setItem(CLAVE, JSON.stringify({ token, email }));
    } catch {
      // Sin almacenamiento, una recarga pedirá un enlace nuevo.
    }
    return { token, email };
  }

  try {
    const guardado = window.sessionStorage.getItem(CLAVE);
    if (guardado) {
      const d = JSON.parse(guardado) as Partial<EnlaceRestablecer>;
      if (typeof d.token === 'string' && d.token && typeof d.email === 'string' && d.email) return { token: d.token, email: d.email };
    }
  } catch {
    // JSON inválido: se trata como enlace ausente.
  }
  return null;
}
