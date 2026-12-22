<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Http\Request;

final class Auditoria
{
    /** @param array<string, mixed>|null $metadatos */
    public static function registrar(
        string $accion,
        ?string $entidad = null,
        int|string|null $entidadId = null,
        ?string $descripcion = null,
        ?array $metadatos = null,
        ?Request $request = null,
        ?int $userId = null,
    ): void {
        $req = $request ?? (app()->bound('request') ? request() : null);

        AuditLog::create([
            'user_id' => $userId ?? auth()->id(),
            'accion' => $accion,
            'entidad' => $entidad,
            'entidad_id' => $entidadId !== null ? (string) $entidadId : null,
            'descripcion' => $descripcion !== null ? mb_substr($descripcion, 0, 500) : null,
            'metadatos' => $metadatos,
            'ip' => $req?->ip(),
            'user_agent' => $req?->userAgent() ? mb_substr((string) $req->userAgent(), 0, 255) : null,
            'created_at' => now(),
        ]);
    }
}
