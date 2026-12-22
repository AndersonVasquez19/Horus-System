@extends('emails.layouts.base')

@section('contenido')
    <h2 style="margin:0 0 12px;font-size:18px;color:#a8251a;">Certificado anulado</h2>
    <p>Hola <strong>{{ $certificado->estudiante_nombre }}</strong>,</p>
    <p>Informamos que el certificado <code>{{ $certificado->codigo }}</code> correspondiente a <strong>{{ $certificado->curso_nombre }}</strong> ha sido anulado.</p>
    @if ($certificado->motivo_anulacion)
        <p><strong>Motivo:</strong> {{ $certificado->motivo_anulacion }}</p>
    @endif
    <p style="font-size:13px;color:#4a5a70;">Si necesitas aclaración o una nueva emisión, responde a este correo o escríbenos por WhatsApp.</p>
@endsection
