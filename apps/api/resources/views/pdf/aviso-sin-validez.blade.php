{{--
    Franja para documentos de una matrícula eliminada o anulada: se siguen generando para consultar el historial, pero
    no acreditan una matrícula vigente. Recibe `$matricula` (puede ser null).
--}}
@php
    $motivoSinValidez = match (true) {
        $matricula === null => null,
        $matricula->trashed() => 'MATRÍCULA ELIMINADA',
        $matricula->estado === 'anulada' => 'MATRÍCULA ANULADA',
        default => null,
    };
@endphp
@if ($motivoSinValidez !== null)
    <div style="margin-bottom: 12px; padding: 8px 12px; border-radius: 6px; border: 1px solid #dc2626; background: #fef2f2; color: #991b1b; font-weight: bold; font-size: 12px; text-align: center;">
        {{ $motivoSinValidez }} · DOCUMENTO SIN VALIDEZ
    </div>
@endif
