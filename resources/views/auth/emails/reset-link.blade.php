@extends('emails.layouts.base')

@section('asunto', 'Restablecer contraseña')
@section('preheader', 'Crea una nueva contraseña para tu cuenta de administración. El enlace vence en 60 minutos.')
@section('pie', 'Seguridad de acceso administrativo.')

@section('contenido')
    <div style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#C9A24B;">Seguridad de Cuenta</div>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;color:#273C5A;">Restablece tu contraseña</h1>
    <p style="margin:0 0 14px;">Hola {{ $user->name ?? 'usuario' }}, recibimos una solicitud para cambiar la contraseña de tu cuenta de administración.</p>
    <p style="margin:0;">Haz clic en el siguiente botón para crear una nueva contraseña. Este enlace expirará en 60 minutos.</p>

    @include('emails.partials.boton', ['url' => $url, 'texto' => 'Restablecer contraseña'])

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-left:4px solid #C9A24B;border-radius:8px;padding:14px 18px;font-size:14px;line-height:1.6;color:#475569;">
                Si no solicitaste este cambio, puedes ignorar este correo y tu contraseña seguirá vigente.
            </td>
        </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">Si el botón no funciona, copia y pega esta URL en tu navegador:<br>
        <span style="word-break:break-all;color:#1b4469;">{{ $url }}</span></p>
@endsection
