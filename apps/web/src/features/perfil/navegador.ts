/** Resume un User-Agent crudo a «Navegador · Sistema». El texto completo se conserva en `title`. */
export function describirNavegador(ua: string | null): string {
  if (!ua || ua.trim() === '') return 'Navegador desconocido';

  let navegador = 'Navegador web';
  if (/Edg\//i.test(ua)) navegador = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) navegador = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) navegador = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) navegador = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) navegador = 'Safari';

  let sistema = '';
  if (/Windows NT/i.test(ua)) sistema = 'Windows';
  else if (/Android/i.test(ua)) sistema = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) sistema = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) sistema = 'macOS';
  else if (/Linux/i.test(ua)) sistema = 'Linux';

  return sistema !== '' ? `${navegador} · ${sistema}` : navegador;
}
