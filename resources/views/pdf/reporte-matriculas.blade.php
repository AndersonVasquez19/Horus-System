<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  body { font-family: DejaVu Sans, sans-serif; font-size: 10px; color: #0f1b2d; }
  h1 { font-size: 15px; color: #1b4469; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #cbd4df; padding: 5px 6px; text-align: left; }
  th { background: #1b4469; color: #ffffff; }
</style>
</head>
<body>
  <h1>{{ $empresa['nombre'] ?? 'Horus Group SRL' }} — Reporte de Matrículas</h1>
  <div>Periodo: {{ $desde }} al {{ $hasta }} · Generado: {{ now('America/Lima')->format('d/m/Y H:i') }}</div>
  <table>
    <thead>
      <tr><th>Código</th><th>Fecha</th><th>DNI</th><th>Estudiante</th><th>Curso</th><th>Convocatoria</th><th>Total (S/)</th><th>Pagado (S/)</th><th>Estado</th></tr>
    </thead>
    <tbody>
      @forelse ($matriculas as $m)
        <tr>
          <td>{{ $m->codigo }}</td>
          <td>{{ $m->fecha_matricula->format('d/m/Y') }}</td>
          <td>{{ $m->estudiante->dni }}</td>
          <td>{{ $m->estudiante->nombre_completo }}</td>
          <td>{{ $m->curso->nombre }}</td>
          <td>{{ $m->convocatoria->codigo }}</td>
          <td>{{ number_format((float) $m->monto_total, 2) }}</td>
          <td>{{ number_format((float) $m->monto_pagado, 2) }}</td>
          <td>{{ ucfirst($m->estado) }}</td>
        </tr>
      @empty
        <tr><td colspan="9">Sin matrículas en el rango seleccionado.</td></tr>
      @endforelse
    </tbody>
  </table>
</body>
</html>
