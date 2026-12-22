<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Hoja de Reclamación {{ $reclamacion->codigo }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; color: #0f1b2d; font-size: 11px; line-height: 1.45; margin: 0; padding: 24px; }
        .header { border-bottom: 3px solid #1b4469; padding-bottom: 12px; margin-bottom: 18px; }
        .brand { font-size: 16px; font-weight: bold; color: #1b4469; margin: 0; }
        .sub { color: #4a5a70; font-size: 10px; margin: 2px 0 0; }
        .code-box { float: right; text-align: right; background: #eaf1f8; padding: 8px 12px; border: 1px solid #1b4469; }
        .code { font-size: 13px; font-weight: bold; color: #1b4469; }
        .section { margin-top: 14px; border: 1px solid #cbd4df; }
        .section-title { background: #1b4469; color: #fff; font-size: 10px; font-weight: bold; text-transform: uppercase; padding: 5px 10px; letter-spacing: 0.5px; }
        .section-body { padding: 10px; }
        table { width: 100%; border-collapse: collapse; }
        td { padding: 3px 6px; vertical-align: top; }
        .label { font-weight: bold; color: #4a5a70; width: 160px; }
        .text-block { white-space: pre-wrap; margin-top: 4px; }
        .footer { margin-top: 24px; border-top: 1px solid #cbd4df; padding-top: 8px; font-size: 9px; color: #5f6e83; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <div class="code-box">
            <div class="code">{{ $reclamacion->codigo }}</div>
            <div>Fecha límite: {{ $reclamacion->fecha_limite?->format('d/m/Y') }}</div>
            <div style="text-transform: uppercase;">{{ str_replace('_', ' ', $reclamacion->estado) }}</div>
        </div>
        <p class="brand">{{ $empresa['nombre'] ?? 'Horus Group SRL' }}</p>
        <p class="sub">RUC {{ $empresa['ruc'] ?? '20611010977' }} &middot; {{ $empresa['direccion'] ?? '' }}</p>
        <p class="sub">Libro de Reclamaciones Virtual &middot; Hoja de {{ ucfirst($reclamacion->tipo) }}</p>
        <div style="clear: both;"></div>
    </div>

    <div class="section">
        <div class="section-title">1. Identificación del consumidor reclamante</div>
        <div class="section-body">
            <table>
                <tr><td class="label">Nombre completo</td><td>{{ $reclamacion->consumidor_nombre }}</td></tr>
                <tr><td class="label">Documento</td><td>{{ $reclamacion->consumidor_documento_tipo }} {{ $reclamacion->consumidor_documento }}</td></tr>
                <tr><td class="label">Correo electrónico</td><td>{{ $reclamacion->consumidor_email }}</td></tr>
                <tr><td class="label">Teléfono</td><td>{{ $reclamacion->consumidor_telefono ?: '—' }}</td></tr>
                <tr><td class="label">Dirección</td><td>{{ $reclamacion->consumidor_direccion ?: '—' }}</td></tr>
                @if ($reclamacion->es_menor)
                    <tr><td class="label">Apoderado</td><td>{{ $reclamacion->apoderado_nombre }}</td></tr>
                @endif
            </table>
        </div>
    </div>

    <div class="section">
        <div class="section-title">2. Identificación del bien contratado</div>
        <div class="section-body">
            <table>
                <tr><td class="label">Tipo</td><td>{{ ucfirst($reclamacion->bien_tipo) }}</td></tr>
                <tr><td class="label">Monto reclamado</td><td>{{ $reclamacion->monto_reclamado !== null ? 'S/ '.number_format((float) $reclamacion->monto_reclamado, 2) : '—' }}</td></tr>
                <tr><td class="label">Descripción</td><td>{{ $reclamacion->bien_descripcion }}</td></tr>
            </table>
        </div>
    </div>

    <div class="section">
        <div class="section-title">3. Detalle y pedido</div>
        <div class="section-body">
            <strong>Detalle:</strong>
            <div class="text-block">{{ $reclamacion->detalle }}</div>
            <div style="margin-top: 10px;"><strong>Pedido del consumidor:</strong></div>
            <div class="text-block">{{ $reclamacion->pedido }}</div>
        </div>
    </div>

    <div class="section">
        <div class="section-title">4. Observaciones y acciones adoptadas por el proveedor</div>
        <div class="section-body">
            @if ($reclamacion->respuesta)
                <div class="text-block">{{ $reclamacion->respuesta }}</div>
                <p style="font-size: 9px; color: #5f6e83; margin-top: 8px;">
                    Fecha de respuesta: {{ $reclamacion->respondida_at?->format('d/m/Y H:i') }}
                </p>
            @else
                <p style="color: #5f6e83;">Pendiente de respuesta dentro del plazo legal de 15 días hábiles.</p>
            @endif
        </div>
    </div>

    <div class="footer">
        Documento generado conforme al Código de Protección y Defensa del Consumidor (Ley N.° 29571) &middot; {{ $empresa['correo'] ?? '' }} &middot; {{ $empresa['telefono'] ?? '' }}
    </div>
</body>
</html>
