<?php

declare(strict_types=1);

namespace App\Services;

use App\Exceptions\ConsultaDniException;
use App\Support\Entrada;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Consulta de DNI peruano (RENIEC) mediante Decolecta. Servicio ÚNICO y compartido: cualquier módulo que necesite un DNI lo usa;
 * nada más habla con el proveedor.
 *
 * Contrato del proveedor (decisión del propietario, 14/12/2026): `GET {url}?numero={8 dígitos}`, autenticación `Bearer <token>`
 * y respuesta `{ "document_number", "first_name", "first_last_name", "second_last_name", "full_name" }`. Solo se usan esos
 * campos documentados: no se inventan ni se completan datos. Su documentación solo describe el error 400; el resto de estados
 * se traducen por su significado HTTP.
 *
 * Seguridad: el token sale únicamente de `config('services.reniec.token')` (servidor), no se registra ni se devuelve; el
 * proveedor solo se llama por HTTPS; los mensajes del proveedor no se reenvían a la persona usuaria; los logs llevan solo el
 * resultado y el estado HTTP, nunca el DNI ni los nombres. Las consultas correctas se guardan 10 minutos (clave hasheada)
 * para no gastar cupo del proveedor por reintentos.
 */
class ReniecService
{
    public const TTL_CACHE_SEGUNDOS = 600;

    /**
     * @return array{dni: string, nombres: string, apellido_paterno: string, apellido_materno: string}
     *
     * @throws ConsultaDniException
     */
    public function consultarDni(string $dni): array
    {
        if (preg_match('/\A[0-9]{8}\z/', $dni) !== 1) {
            // Defensa en profundidad: la validación HTTP ya lo exige; nunca se envía al proveedor un valor distinto.
            throw ConsultaDniException::de(ConsultaDniException::NO_ENCONTRADO);
        }

        $clave = 'reniec:dni:'.hash_hmac('sha256', $dni, Entrada::texto(config('app.key')));
        $enCache = Cache::get($clave);
        if (is_array($enCache)) {
            return [
                'dni' => Entrada::texto($enCache['dni'] ?? ''),
                'nombres' => Entrada::texto($enCache['nombres'] ?? ''),
                'apellido_paterno' => Entrada::texto($enCache['apellido_paterno'] ?? ''),
                'apellido_materno' => Entrada::texto($enCache['apellido_materno'] ?? ''),
            ];
        }

        $resultado = $this->normalizar($dni, $this->solicitar($dni));
        Cache::put($clave, $resultado, self::TTL_CACHE_SEGUNDOS);

        return $resultado;
    }

    private function solicitar(string $dni): Response
    {
        $token = config('services.reniec.token');
        $url = Entrada::texto(config('services.reniec.url'));
        if (! is_string($token) || trim($token) === '' || ! str_starts_with($url, 'https://')) {
            Log::error('reniec.configuracion_invalida');
            throw ConsultaDniException::de(ConsultaDniException::NO_CONFIGURADO);
        }

        try {
            $respuesta = Http::acceptJson()
                ->withToken($token)
                ->connectTimeout(5)
                ->timeout(15)
                ->get($url, ['numero' => $dni]);
        } catch (ConnectionException) {
            Log::warning('reniec.sin_conexion');
            throw ConsultaDniException::de(ConsultaDniException::NO_DISPONIBLE);
        } catch (Throwable) {
            Log::warning('reniec.error_inesperado');
            throw ConsultaDniException::de(ConsultaDniException::NO_DISPONIBLE);
        }

        if ($respuesta->successful()) {
            return $respuesta;
        }

        $estado = $respuesta->status();
        Log::warning('reniec.error_http', ['estado' => $estado]);

        throw ConsultaDniException::de(match (true) {
            $estado === 401 || $estado === 403 => ConsultaDniException::NO_AUTORIZADO,
            $estado === 404 || $estado === 422 => ConsultaDniException::NO_ENCONTRADO,
            $estado === 429 => ConsultaDniException::LIMITE,
            default => ConsultaDniException::NO_DISPONIBLE,
        });
    }

    /**
     * @return array{dni: string, nombres: string, apellido_paterno: string, apellido_materno: string}
     */
    private function normalizar(string $dni, Response $respuesta): array
    {
        try {
            $cuerpo = $respuesta->json();
        } catch (Throwable) {
            $cuerpo = null;
        }

        if (! is_array($cuerpo)) {
            Log::warning('reniec.respuesta_ilegible');
            throw ConsultaDniException::de(ConsultaDniException::RESPUESTA_INCOMPLETA);
        }

        $numero = $cuerpo['document_number'] ?? null;
        $nombres = $this->texto($cuerpo['first_name'] ?? null);
        $paterno = $this->texto($cuerpo['first_last_name'] ?? null);
        $materno = $this->texto($cuerpo['second_last_name'] ?? null);

        // Debe coincidir el DNI consultado y venir nombres y primer apellido. El segundo apellido puede ser vacío.
        if ($numero === null || Entrada::texto($numero) !== $dni || $nombres === '' || $paterno === '') {
            Log::warning('reniec.respuesta_incompleta');
            throw ConsultaDniException::de(ConsultaDniException::RESPUESTA_INCOMPLETA);
        }

        return ['dni' => $dni, 'nombres' => $nombres, 'apellido_paterno' => $paterno, 'apellido_materno' => $materno];
    }

    private function texto(mixed $valor): string
    {
        return is_string($valor) ? trim((string) preg_replace('/\s+/u', ' ', $valor)) : '';
    }
}
