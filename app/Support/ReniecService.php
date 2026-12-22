<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ReniecService
{
    /**
     * Consulta un DNI peruano en Decolecta desde el servidor.
     *
     * @return array{ok: bool, data?: array{dni: string, nombres: string, apellidos: string, nombre_completo: string}, message?: string}
     */
    public function consultarDni(string $dni): array
    {
        if (preg_match('/^\d{8}$/', $dni) !== 1) {
            return ['ok' => false, 'message' => 'El DNI debe tener exactamente 8 dígitos.'];
        }

        $token = config('services.reniec.token');
        $url = config('services.reniec.url', 'https://api.decolecta.com/v1/reniec/dni');

        if (! is_string($token) || trim($token) === '') {
            return ['ok' => false, 'message' => 'El servicio de consulta de DNI no está configurado.'];
        }

        $endpoint = is_string($url) && trim($url) !== '' ? $url : 'https://api.decolecta.com/v1/reniec/dni';

        try {
            $response = Http::withToken($token)
                ->acceptJson()
                ->timeout(8)
                ->connectTimeout(4)
                ->get($endpoint, ['numero' => $dni]);

            if (! $response->successful()) {
                return ['ok' => false, 'message' => 'No se encontraron datos para el DNI ingresado.'];
            }

            /** @var array<string, mixed> $json */
            $json = is_array($raw = $response->json()) ? $raw : [];
            $nombresRaw = $json['first_name'] ?? $json['nombres'] ?? '';
            $paternoRaw = $json['first_last_name'] ?? $json['apellidoPaterno'] ?? '';
            $maternoRaw = $json['second_last_name'] ?? $json['apellidoMaterno'] ?? '';
            $nombres = is_string($nombresRaw) ? trim($nombresRaw) : '';
            $paterno = is_string($paternoRaw) ? trim($paternoRaw) : '';
            $materno = is_string($maternoRaw) ? trim($maternoRaw) : '';
            $apellidos = trim($paterno.' '.$materno);

            if ($nombres === '' && $apellidos === '') {
                return ['ok' => false, 'message' => 'La respuesta del proveedor no contiene nombres válidos.'];
            }

            return [
                'ok' => true,
                'data' => [
                    'dni' => $dni,
                    'nombres' => $nombres,
                    'apellidos' => $apellidos,
                    'nombre_completo' => trim($nombres.' '.$apellidos),
                ],
            ];
        } catch (Throwable) {
            Log::warning('reniec.consulta_fallida');

            return ['ok' => false, 'message' => 'No fue posible consultar RENIEC en este momento.'];
        }
    }
}
