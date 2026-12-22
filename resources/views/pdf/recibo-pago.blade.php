<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  body { font-family: DejaVu Sans, sans-serif; color: #0f1b2d; font-size: 11px; }
  .header { border-bottom: 3px solid #1b4469; padding-bottom: 10px; margin-bottom: 18px; }
  .brand { font-size: 18px; font-weight: bold; color: #1b4469; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd4df; padding: 6px 8px; text-align: left; }
  th { background: #eaf1f8; color: #1b4469; }
  .totals { margin-top: 14px; text-align: right; font-size: 12px; }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">{{ $empresa['nombre'] ?? 'Horus Group SRL' }}</div>
    <div>RUC {{ $empresa['ruc'] ?? '20611010977' }} · Resumen interno de pagos</div>
  </div>
  <p><strong>Matrícula:</strong> {{ $obligacion->matricula->codigo }}<br>
     <strong>Estudiante:</strong> {{ $obligacion->matricula->estudiante->nombre_completo }} (DNI {{ $obligacion->matricula->estudiante->dni }})<br>
     <strong>Curso:</strong> {{ $obligacion->matricula->curso->nombre }}<br>
     <strong>Estado obligación:</strong> {{ ucfirst($obligacion->estado) }}</p>
  <table>
    <thead>
      <tr><th>Fecha</th><th>Tipo</th><th>Método</th><th>Referencia</th><th>Estado</th><th>Monto (S/)</th></tr>
    </thead>
    <tbody>
      @forelse ($obligacion->transacciones as $tx)
        <tr>
          <td>{{ $tx->fecha_pago->format('d/m/Y') }}</td>
          <td>{{ ucfirst($tx->tipo) }}</td>
          <td>{{ $tx->metodo->nombre ?? '-' }}</td>
          <td>{{ $tx->referencia ?? '-' }}</td>
          <td>{{ ucfirst($tx->estado) }}</td>
          <td>{{ number_format((float) $tx->monto, 2) }}</td>
        </tr>
      @empty
        <tr><td colspan="6">Sin transacciones registradas.</td></tr>
      @endforelse
    </tbody>
  </table>
  <div class="totals">
    Total: <strong>S/ {{ number_format((float) $obligacion->monto_total, 2) }}</strong> ·
    Pagado: <strong>S/ {{ number_format((float) $obligacion->monto_pagado, 2) }}</strong> ·
    Saldo: <strong>S/ {{ number_format((float) $obligacion->saldo_pendiente, 2) }}</strong>
  </div>
</body>
</html>
