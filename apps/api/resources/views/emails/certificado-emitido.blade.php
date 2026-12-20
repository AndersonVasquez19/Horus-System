@extends('emails.layouts.base')

@section('asunto', 'Tu certificado')
@section('preheader', 'Tu certificado del curso '.$courseName.' está listo. Código '.$codigo.'.')

@section('contenido')
    <div style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#C9A24B;">Certificación Oficial</div>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;color:#273C5A;">Tu certificado está listo</h1>
    <p style="margin:0 0 14px;">Hola, {{ $studentName }}.</p>
    <p style="margin:0 0 22px;">Horus Group emitió tu certificado del curso <strong>{{ $courseName }}</strong>.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
        <tr>
            <td align="center" bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-top:3px solid #273C5A;border-radius:8px;padding:18px 20px;">
                <div style="font-size:11px;line-height:1.4;letter-spacing:0.1em;text-transform:uppercase;color:#526575;">Código del certificado</div>
                <div style="margin-top:6px;font-family:'Courier New',Courier,monospace;font-size:22px;line-height:1.3;font-weight:bold;letter-spacing:0.06em;color:#273C5A;">{{ $codigo }}</div>
            </td>
        </tr>
    </table>

    @if ($urlVerificacion !== null)
        <p style="margin:0 0 4px;">Cualquier persona puede comprobar que es auténtico en este enlace:</p>
        @include('emails.partials.boton', ['url' => $urlVerificacion, 'texto' => 'Verificar certificado'])
        <p style="margin:0 0 20px;font-size:13px;color:#64748b;">Si el botón no funciona, copia esta dirección en tu navegador:<br>
            <a href="{{ $urlVerificacion }}" style="color:#1b4469;word-break:break-all;">{{ $urlVerificacion }}</a></p>
    @endif

    <p style="margin:0 0 14px;">Adjuntamos tu certificado en PDF. Si necesitas el documento impreso, comunícate con nuestro equipo.</p>
    <p style="margin:0;font-size:13px;color:#64748b;">Si no reconoces este certificado, comunícate con nuestro equipo por los canales indicados.</p>
@endsection
