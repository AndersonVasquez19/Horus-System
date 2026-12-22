@extends('emails.layouts.base')

@section('contenido')
    <h2 style="margin:0 0 12px;font-size:18px;color:#1b4469;">Tu certificado está listo</h2>
    <p>Hola <strong>{{ $certificado->estudiante_nombre }}</strong>,</p>
    <p>Se ha emitido tu certificado digital por haber culminado <strong>{{ $certificado->curso_nombre }}</strong> ({{ $certificado->duracion_horas }} horas).</p>
    <p><strong>Código de verificación:</strong> <code>{{ $certificado->codigo }}</code></p>
    <p style="margin:20px 0;">
        <a href="{{ $verificacionUrl }}" style="display:inline-block;background:#1b4469;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold;">
            Verificar certificado en línea
        </a>
    </p>
    <p style="font-size:12px;color:#4a5a70;">Adjuntamos el PDF oficial con código QR verificable.</p>
@endsection
