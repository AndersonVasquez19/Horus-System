<?php

declare(strict_types=1);

namespace App\Http\Controllers\Webhooks;

use App\Http\Controllers\Controller;
use App\Models\AvisoExterno;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ResendWebhookController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $secretRaw = config('services.resend.webhook_secret', '');
        $secret = is_string($secretRaw) ? $secretRaw : '';
        if ($secret === '') {
            return response()->json(['status' => 'disabled'], 200);
        }

        $signature = (string) $request->header('svix-signature', '');
        $msgId = (string) $request->header('svix-id', '');
        $timestamp = (string) $request->header('svix-timestamp', '');

        if ($signature === '' || $msgId === '' || $timestamp === '') {
            return response()->json(['message' => 'Firma incompleta.'], 401);
        }

        $rawSecret = str_starts_with($secret, 'whsec_') ? base64_decode(substr($secret, 6), true) : $secret;
        if (! is_string($rawSecret) || $rawSecret === '') {
            return response()->json(['message' => 'Configuración inválida.'], 500);
        }

        $signedContent = "{$msgId}.{$timestamp}.".$request->getContent();
        $expected = base64_encode(hash_hmac('sha256', $signedContent, $rawSecret, true));

        $valid = false;
        foreach (explode(' ', $signature) as $part) {
            if (str_starts_with($part, 'v1,') && hash_equals($expected, substr($part, 3))) {
                $valid = true;
                break;
            }
        }

        if (! $valid) {
            return response()->json(['message' => 'Firma inválida.'], 401);
        }

        /** @var array<string, mixed> $payload */
        $payload = $request->json()->all();
        $typeRaw = $payload['type'] ?? '';
        $type = is_string($typeRaw) ? $typeRaw : '';
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : [];
        $emailIdRaw = $data['email_id'] ?? '';
        $emailId = is_string($emailIdRaw) ? $emailIdRaw : '';

        if ($emailId !== '') {
            $estado = match ($type) {
                'email.delivered' => 'delivered',
                'email.bounced' => 'bounced',
                'email.complained' => 'failed',
                default => null,
            };

            if ($estado !== null) {
                AvisoExterno::query()
                    ->where('proveedor_id', $emailId)
                    ->update(['estado' => $estado, 'ultimo_evento_at' => now()]);
            }
        }

        return response()->json(['ok' => true]);
    }
}
