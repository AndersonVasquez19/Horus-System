<?php

return [
    'enabled' => (bool) env('RECLAMACIONES_ENABLED', true),
    'mail_enabled' => (bool) env('RECLAMACIONES_MAIL_ENABLED', false),
    'empresa_email' => env('RECLAMACIONES_EMPRESA_EMAIL', 'horusgroupcajamarca@gmail.com'),
    'plazo_dias_habiles' => 15,
];
