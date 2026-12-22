<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $titulo ?? config('academico.empresa.nombre', 'Horus Group SRL') }}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#0f1b2d;line-height:1.55;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e2e7ee;border-radius:10px;overflow:hidden;">
                    <tr>
                        <td style="background:#1b4469;padding:18px 24px;border-bottom:3px solid #c9a24b;">
                            <strong style="color:#ffffff;font-size:15px;letter-spacing:0.3px;">
                                {{ config('academico.empresa.nombre', 'Horus Group SRL') }}
                            </strong>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px 24px;font-size:14px;color:#0f1b2d;">
                            @yield('contenido')
                        </td>
                    </tr>
                    <tr>
                        <td style="background:#f1f4f8;padding:16px 24px;font-size:12px;color:#4a5a70;border-top:1px solid #e2e7ee;">
                            {{ config('academico.empresa.nombre', 'Horus Group SRL') }} &middot; {{ config('academico.empresa.direccion', '') }}<br>
                            Tel&eacute;fono / WhatsApp: {{ config('academico.empresa.telefono', '') }}<br>
                            Correo: <a href="mailto:{{ config('academico.empresa.correo', '') }}" style="color:#1b4469;">{{ config('academico.empresa.correo', '') }}</a>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
