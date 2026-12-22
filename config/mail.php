<?php

return [
    'default' => env('MAIL_MAILER', 'log'),
    'mailers' => [
        'log' => ['transport' => 'log', 'channel' => env('MAIL_LOG_CHANNEL')],
        'array' => ['transport' => 'array'],
        'resend' => ['transport' => 'resend'],
        'failover' => ['transport' => 'failover', 'mailers' => ['resend', 'log']],
    ],
    'from' => [
        'address' => env('MAIL_FROM_ADDRESS', 'no-reply@horusgroupsrl.com'),
        'name' => env('MAIL_FROM_NAME', 'Horus Group'),
    ],
];
