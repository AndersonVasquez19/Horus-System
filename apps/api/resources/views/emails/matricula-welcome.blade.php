@extends('emails.layouts.base')

@section('asunto', 'Matrícula registrada')
@section('preheader', 'Hemos registrado tu matrícula en el curso '.$courseName.'.')

@php
    $mod = strtolower(trim((string) ($modalidad ?? '')));
    $detalleModalidad = match ($mod) {
        'virtual' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios de las sesiones en vivo que se realizarán mediante Google Meet.',
        'presencial' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios y el lugar de encuentro para el desarrollo de la parte teórica y práctica.',
        'semipresencial', 'hibrido' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios de las sesiones virtuales por Google Meet y de los encuentros presenciales para la parte teórica y práctica.',
        default => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso, donde recibirás los horarios y las coordinaciones de inicio.',
    };
@endphp

@section('contenido')
    <div style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#C9A24B;">Registro Académico</div>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;color:#273C5A;">¡Te damos la bienvenida!</h1>
    <p style="margin:0 0 14px;">Hola, {{ $studentName }}.</p>
    <p style="margin:0 0 14px;">Hemos registrado tu matrícula en el curso <strong>{{ $courseName }}</strong>.</p>
    <p style="margin:0 0 22px;color:#475569;">Este mensaje confirma el registro de tu matrícula. No constituye una confirmación de pago.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
        <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-left:4px solid #C9A24B;border-radius:8px;padding:18px 20px;">
                <h2 style="margin:0 0 8px;font-size:16px;line-height:1.3;color:#273C5A;">Próximos pasos</h2>
                <p style="margin:0;font-size:14px;line-height:1.65;color:#334155;">{{ $detalleModalidad }}</p>
            </td>
        </tr>
    </table>

    <p style="margin:0;font-size:13px;color:#64748b;">Si no reconoces esta matrícula, comunícate con nuestro equipo por los canales indicados.</p>
@endsection
