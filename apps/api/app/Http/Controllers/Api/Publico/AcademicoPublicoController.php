<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Publico;

use App\Http\Controllers\Controller;
use App\Models\Convocatoria;
use Illuminate\Http\JsonResponse;

/**
 * Endpoints públicos de solo lectura para Horus Academic (vía BFF):
 *  - Cronograma público de una edición (sin login, cero PII, sin enlaces virtuales).
 */
final class AcademicoPublicoController extends Controller
{
    public function cronograma(string $codigo): JsonResponse
    {
        $convocatoria = Convocatoria::query()
            ->where('codigo', strtoupper(trim($codigo)))
            ->whereIn('estado', ['abierta', 'en_curso', 'cerrada'])
            ->with(['curso:id,codigo,nombre', 'horarios'])
            ->firstOrFail();

        $horarios = $convocatoria->horarios
            ->sortBy(['dia_semana', 'hora_inicio'])
            ->values()
            ->map(fn ($h): array => [
                'dia_semana' => (int) $h->dia_semana,
                'hora_inicio' => substr((string) $h->hora_inicio, 0, 5),
                'hora_fin' => substr((string) $h->hora_fin, 0, 5),
            ])
            ->all();

        return response()->json([
            'data' => [
                'codigo' => $convocatoria->codigo,
                'nombre' => $convocatoria->nombre ?? $convocatoria->curso?->nombre,
                'curso' => $convocatoria->curso?->nombre,
                'modalidad' => $convocatoria->modalidad,
                'estado' => $convocatoria->estado,
                'fecha_inicio' => $convocatoria->fecha_inicio->toDateString(),
                'fecha_fin' => $convocatoria->fecha_fin->toDateString(),
                'horarios' => $horarios,
            ],
        ]);
    }
}
