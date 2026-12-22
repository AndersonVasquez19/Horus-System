<?php

return [
    'resend' => [
        'key' => env('RESEND_API_KEY'),
        'webhook_secret' => env('RESEND_WEBHOOK_SECRET'),
    ],
    'reniec' => [
        'url' => env('RENIEC_API_URL', 'https://api.decolecta.com/v1/reniec/dni'),
        'token' => env('RENIEC_API_TOKEN'),
    ],
];
