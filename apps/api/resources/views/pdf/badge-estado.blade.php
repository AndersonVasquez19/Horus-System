@php
    $estadoNormalizado = strtolower(trim((string) ($estado ?? '')));
    $badgeClass = match ($estadoNormalizado) {
        'pagada', 'pagado', 'activo', 'activa', 'aprobado', 'aprobada', 'completado', 'finalizado' => 'badge-success',
        'pendiente', 'parcial', 'en revision', 'en_revision', 'en proceso', 'en_proceso' => 'badge-warning',
        'vencida', 'vencido', 'anulada', 'anulado', 'rechazado', 'rechazada', 'cancelado', 'cancelada' => 'badge-danger',
        default => 'badge-neutral',
    };
@endphp

<span class="badge {{ $badgeClass }}">
    {{ ucfirst($estado ?? '—') }}
</span>
