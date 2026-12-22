<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  @page { margin: 20px; }
  body { font-family: DejaVu Sans, sans-serif; color: #0A2540; text-align: center; }
  .frame { border: 8px solid #1b4469; padding: 36px; height: 90%; position: relative; }
  .inner { border: 2px solid #c9a24b; padding: 32px; }
  .org { font-size: 22px; font-weight: bold; letter-spacing: 2px; color: #1b4469; text-transform: uppercase; }
  .title { font-size: 38px; font-weight: bold; margin: 18px 0 8px; color: #0A2540; }
  .sub { font-size: 13px; color: #4a5a70; }
  .name { font-size: 28px; font-weight: bold; color: #1b4469; border-bottom: 2px solid #c9a24b; display: inline-block; padding: 6px 24px; margin: 18px 0; }
  .course { font-size: 18px; font-weight: bold; margin: 8px 0; }
  .meta { font-size: 12px; color: #4a5a70; margin-top: 16px; }
  .qr { margin-top: 24px; }
  .qr img { width: 92px; height: 92px; }
  .code { font-size: 10px; color: #5f6e83; margin-top: 4px; }
</style>
</head>
<body>
  <div class="frame">
    <div class="inner">
      <div class="org">{{ $empresa['nombre'] ?? 'Horus Group SRL' }}</div>
      <div class="sub">Formación y Capacitación Profesional · Cajamarca, Perú</div>
      <div class="title">CERTIFICADO</div>
      <div class="sub">Se otorga el presente certificado a:</div>
      <div class="name">{{ $certificado->estudiante_nombre }}</div>
      <div class="sub">Identificado(a) con DNI N.º {{ $certificado->estudiante_dni }}, por haber participado en el curso:</div>
      <div class="course">«{{ $certificado->curso_nombre }}»</div>
      <div class="meta">Duración: {{ $certificado->duracion_horas }} horas académicas · Emitido el {{ $certificado->fecha_emision->format('d/m/Y') }}</div>
      <div class="qr">
        <img src="{{ $qrDataUri }}" alt="QR de verificación">
        <div class="code">Código: {{ $certificado->codigo }} · Verifica en {{ $verificacionUrl }}</div>
      </div>
    </div>
  </div>
</body>
</html>
