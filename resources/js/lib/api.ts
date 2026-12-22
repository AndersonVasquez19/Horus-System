function leerCookie(nombre: string): string | null {
  const match = document.cookie.match(new RegExp(`(^|; )${nombre}=([^;]*)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function apiJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const xsrf = leerCookie('XSRF-TOKEN');
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (xsrf) {
    headers.set('X-XSRF-TOKEN', xsrf);
  }

  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || `Error HTTP ${response.status}`);
  }

  return response.json() as Promise<T>;
}
