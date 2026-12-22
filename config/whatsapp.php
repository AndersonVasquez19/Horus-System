<?php

return [
    'public_number' => env('WHATSAPP_PUBLIC_NUMBER', '51972021374'),
    'cloud_enabled' => (bool) env('WHATSAPP_CLOUD_ENABLED', false),
    'cloud_token' => env('WHATSAPP_CLOUD_TOKEN'),
    'cloud_phone_id' => env('WHATSAPP_CLOUD_PHONE_ID'),
    'api_version' => 'v21.0',
];
