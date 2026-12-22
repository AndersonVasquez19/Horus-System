@extends('emails.layouts.base')

@section('contenido')
    <h2 style="margin:0 0 12px;font-size:18px;color:#1b4469;">¡Matrícula registrada!</h2>
    <p>Hola <strong>{{ $matricula->estudiante->nombres }}</strong>,</p>
    <p>Confirmamos el registro de tu matrícula en <strong>{{ $matricula->curso->nombre }}</strong> ({{ $matricula->convocatoria->nombre }}).</p>
    <table role="presentation" style="width:100%;background:#f4f6f9;border-radius:8px;padding:12px;margin:16px 0;font-size:13px;">
        <tr><td><strong>Código:</strong></td><td>{{ $matricula->codigo }}</td></tr>
        <tr><td><strong>Fecha de inicio:</strong></td><td>{{ $matricula->convocatoria->fecha_inicio->format('d/m/Y') }}</td></tr>
        <tr><td><strong>Modalidad:</strong></td><td>{{ ucfirst($matricula->convocatoria->modalidad) }}</td></tr>
    </table>
    <p style="font-size:13px;color:#4a5a70;">Nuestro equipo se pondrá en contacto contigo por WhatsApp con las indicaciones de inicio.</p>
@endsection
