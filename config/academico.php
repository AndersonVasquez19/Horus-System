<?php

return [
    'cupos_maximos' => (int) env('ACADEMICO_CUPOS_MAXIMOS', 10),
    'duracion_horas_maxima' => 2000,
    'precio_maximo' => '99999999.99',
    'ediciones_estados_auto' => [
        'activo' => (bool) env('EDICIONES_ESTADOS_AUTO_ENABLED', false),
    ],
    'matricula_mail_enabled' => (bool) env('MATRICULA_MAIL_ENABLED', false),
    'certificado_mail_enabled' => (bool) env('CERTIFICADO_MAIL_ENABLED', false),
    'recordatorios_internos_enabled' => (bool) env('RECORDATORIOS_INTERNOS_ENABLED', true),
    'recordatorios_mail_enabled' => (bool) env('RECORDATORIOS_MAIL_ENABLED', false),
    'empresa' => [
        'nombre' => 'Horus Group SRL',
        'ruc' => '20611010977',
        'direccion' => 'Jr. Silva Santisteban 1170 - Barrio San Sebastián, Cajamarca',
        'telefono' => '+51 972 021 374',
        'correo' => 'horusgroupcajamarca@gmail.com',
        'moneda' => 'PEN',
    ],
];
