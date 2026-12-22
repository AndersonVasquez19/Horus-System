@extends('emails.layouts.base')

@section('contenido')
    <h2 style="margin:0 0 12px;font-size:18px;color:#1b4469;">Actualización de tu hoja {{ $reclamacion->codigo }}</h2>
    <p>Hola <strong>{{ $reclamacion->consumidor_nombre }}</strong>,</p>
    @if ($esAcuse)
        <p>Confirmamos la recepción de tu <strong>{{ $reclamacion->tipo }}</strong> en nuestro Libro de Reclamaciones virtual.</p>
        <p><strong>Código:</strong> <code>{{ $reclamacion->codigo }}</code><br>
           <strong>Plazo máximo de respuesta:</strong> {{ $reclamacion->fecha_limite?->format('d/m/Y') }} (15 días hábiles)</p>
    @else
        <p>Hemos registrado una actualización sobre tu hoja <code>{{ $reclamacion->codigo }}</code> (estado: <strong>{{ str_replace('_', ' ', $reclamacion->estado) }}</strong>).</p>
        @if ($reclamacion->respuesta)
            <div style="background:#f4f6f9;border-left:3px solid #1b4469;padding:12px;margin:14px 0;white-space:pre-line;">{{ $reclamacion->respuesta }}</div>
        @endif
    @endif
@endsection
