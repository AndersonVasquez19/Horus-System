@php
    $mod = strtolower(trim((string) ($modalidad ?? '')));
    $detalleModalidad = match ($mod) {
        'virtual' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios de las sesiones en vivo que se realizarán mediante Google Meet.',
        'presencial' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios y el lugar de encuentro para el desarrollo de la parte teórica y práctica.',
        'semipresencial', 'hibrido' => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso. Asimismo, te confirmaremos los horarios de las sesiones virtuales por Google Meet y de los encuentros presenciales para la parte teórica y práctica.',
        default => 'Un asesor de nuestro equipo se comunicará contigo a la brevedad para brindarte los detalles de tu matrícula e incorporarte al grupo oficial de WhatsApp del curso, donde recibirás los horarios y las coordinaciones de inicio.',
    };
@endphp
HORUS GROUP

¡Te damos la bienvenida!

Hola, {!! str_replace(["\r", "\n"], ' ', $studentName) !!}.

Hemos registrado tu matrícula en el curso {!! str_replace(["\r", "\n"], ' ', $courseName) !!}.

Este mensaje confirma el registro de tu matrícula. No constituye una confirmación de pago.

Próximos pasos
{!! $detalleModalidad !!}

Teléfono o WhatsApp: +51 972 021 374
Correo: horusgroupcajamarca@gmail.com

Si no reconoces esta matrícula, comunícate con nuestro equipo por los canales indicados.
