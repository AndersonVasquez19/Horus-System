<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  body { font-family: DejaVu Sans, sans-serif; color: #0f1b2d; font-size: 12px; }
  .header { border-bottom: 3px solid #1b4469; padding-bottom: 12px; margin-bottom: 24px; }
  .brand { font-size: 20px; font-weight: bold; color: #1b4469; }
  .sub { font-size: 11px; color: #4a5a70; }
  h1 { font-size: 16px; color: #1b4469; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd4df; padding: 8px 10px; text-align: left; }
  th { background: #eaf1f8; color: #1b4469; width: 32%; }
  .footer { margin-top: 32px; font-size: 10px; color: #5f6e83; border-top: 1px solid #e2e7ee; padding-top: 8px; }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">{{ $empresa['nombre'] ?? 'Horus Group SRL' }}</div>
    <div class="sub">RUC {{ $empresa['ruc'] ?? '20611010977' }} · {{ $empresa['direccion'] ?? 'Cajamarca' }}</div>
  </div>
  <h1>Constancia de Matrícula</h1>
  <p>Se deja constancia de la matrícula registrada en nuestro sistema académico con el siguiente detalle:</p>
  <table>
    <tr><th>Código de matrícula</th><td>{{ $matricula->codigo }}</td></tr>
    <tr><th>Estudiante</th><td>{{ $matricula->estudiante->nombre_completo }}</td></tr>
    <tr><th>DNI</th><td>{{ $matricula->estudiante->dni }}</td></tr>
    <tr><th>Curso</th><td>{{ $matricula->curso->nombre }}</td></tr>
    <tr><th>Convocatoria / Edición</th><td>{{ $matricula->convocatoria->nombre }} ({{ $matricula->convocatoria->codigo }})</td></tr>
    <tr><th>Modalidad</th><td>{{ ucfirst($matricula->convocatoria->modalidad) }}</td></tr>
    <tr><th>Fecha de matrícula</th><td>{{ $matricula->fecha_matricula->format('d/m/Y') }}</td></tr>
    <tr><th>Estado</th><td>{{ ucfirst($matricula->estado) }}</td></tr>
    @if ($mostrarMontos)
      <tr><th>Monto total</th><td>S/ {{ number_format((float) $matricula->monto_total, 2) }}</td></tr>
      <tr><th>Monto pagado</th><td>S/ {{ number_format((float) $matricula->monto_pagado, 2) }}</td></tr>
    @endif
  </table>
  <div class="footer">Documento emitido por {{ $empresa['nombre'] ?? 'Horus Group SRL' }} · {{ now('America/Lima')->format('d/m/Y H:i') }}</div>
</body>
</html>
