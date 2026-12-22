export function formatoMoneda(valor: number | string | null | undefined): string {
  const num = Number(valor ?? 0);
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = iso.length === 10 ? new Date(`${iso}T12:00:00-05:00`) : new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(fecha);
}

export function formatoFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(fecha);
}

export function enlaceWhatsapp(telefono: string | null | undefined, mensaje = ''): string {
  const digits = String(telefono || '51972021374').replace(/\D+/g, '');
  const normalized = digits.length === 9 && digits.startsWith('9') ? `51${digits}` : digits;
  const base = `https://wa.me/${normalized}`;
  return mensaje ? `${base}?text=${encodeURIComponent(mensaje)}` : base;
}
