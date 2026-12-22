<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

final class WhatsAppService
{
    public static function enlaceManual(?string $telefono, string $mensaje = ''): string
    {
        if ($telefono !== null && $telefono !== '') {
            $raw = $telefono;
        } else {
            $publico = config('whatsapp.public_number', '51972021374');
            $raw = is_string($publico) ? $publico : '51972021374';
        }
        $numero = preg_replace('/\D+/', '', $raw) ?? '';
        if (strlen($numero) === 9 && str_starts_with($numero, '9')) {
            $numero = '51'.$numero;
        }
        $base = 'https://wa.me/'.$numero;

        return $mensaje !== '' ? $base.'?text='.rawurlencode($mensaje) : $base;
    }

    /**
     * Envía una plantilla genérica por WhatsApp Cloud API (solo si está habilitada).
     */
    public function enviarPlantilla(string $telefono, string $templateName, string $languageCode = 'es'): bool
    {
        if (! config('whatsapp.cloud_enabled', false)) {
            return false;
        }

        $token = config('whatsapp.cloud_token');
        $phoneId = config('whatsapp.cloud_phone_id');
        if (! is_string($token) || ! is_string($phoneId) || $token === '' || $phoneId === '') {
            return false;
        }

        $numero = preg_replace('/\D+/', '', $telefono) ?? '';
        if (strlen($numero) === 9 && str_starts_with($numero, '9')) {
            $numero = '51'.$numero;
        }

        $versionRaw = config('whatsapp.api_version', 'v21.0');
        $version = is_string($versionRaw) && $versionRaw !== '' ? $versionRaw : 'v21.0';

        try {
            $response = Http::withToken($token)
                ->timeout(10)
                ->post("https://graph.facebook.com/{$version}/{$phoneId}/messages", [
                    'messaging_product' => 'whatsapp',
                    'to' => $numero,
                    'type' => 'template',
                    'template' => [
                        'name' => $templateName,
                        'language' => ['code' => $languageCode],
                    ],
                ]);

            return $response->successful();
        } catch (Throwable) {
            Log::warning('whatsapp.cloud_fallo');

            return false;
        }
    }
}
