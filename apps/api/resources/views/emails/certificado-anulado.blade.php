@extends('emails.layouts.base')

@section('asunto', 'Tu certificado fue anulado')
@section('preheader', 'El certificado '.$codigo.' del curso '.$courseName.' fue anulado y ya no tiene validez.')

@section('contenido')
    <div style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#b91c1c;">Certificación Oficial</div>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;color:#273C5A;">Tu certificado fue anulado</h1>
    <p style="margin:0 0 14px;">Hola, {{ $studentName }}.</p>
    <p style="margin:0 0 22px;">Horus Group anuló tu certificado del curso <strong>{{ $courseName }}</strong>. Desde ahora ese documento ya no tiene validez.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
        <tr>
            <td align="center" bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-top:3px solid #b91c1c;border-radius:8px;padding:18px 20px;">
                <div style="font-size:11px;line-height:1.4;letter-spacing:0.1em;text-transform:uppercase;color:#526575;">Código del certificado anulado</div>
                <div style="margin-top:6px;font-family:'Courier New',Courier,monospace;font-size:22px;line-height:1.3;font-weight:bold;letter-spacing:0.06em;color:#273C5A;">{{ $codigo }}</div>
            </td>
        </tr>
    </table>

    <p style="margin:0 0 14px;">Adjuntamos el documento anulado, para tu constancia.</p>
    <p style="margin:0;font-size:13px;color:#64748b;">Si tienes dudas sobre esta anulación, comunícate con nuestro equipo por los canales indicados.</p>
@endsection
