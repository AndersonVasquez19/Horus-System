<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Estudiante;
use App\Models\NotaEstudiante;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Notas internas de seguimiento de un estudiante. Sustituye a la vista 360° retirada el 30/11/2026: solo se listan y se
 * agregan (no se editan ni se borran) y la auditoría nunca copia el texto.
 */
final class NotasEstudiante
{
    /** @return Builder<NotaEstudiante> notas del estudiante, de la más reciente a la más antigua */
    public function consulta(Estudiante $estudiante): Builder
    {
        return NotaEstudiante::query()->where('estudiante_id', $estudiante->id)->with('autor:id,name')->orderByDesc('created_at')->orderByDesc('id');
    }

    /** @return array{identificador: string, texto: string, creado: string|null, autor: string|null} */
    public function representar(NotaEstudiante $nota): array
    {
        return [
            'identificador' => $nota->identificador,
            'texto' => $nota->texto,
            'creado' => $nota->created_at?->toIso8601String(),
            'autor' => $nota->autor->name ?? null,
        ];
    }

    /** @return array{identificador: string, texto: string, creado: string|null, autor: string|null} */
    public function agregar(User $actor, Estudiante $estudiante, string $texto): array
    {
        return DB::transaction(function () use ($actor, $estudiante, $texto): array {
            $nota = new NotaEstudiante;
            $nota->identificador = (string) Str::uuid();
            $nota->estudiante_id = $estudiante->id;
            $nota->texto = trim($texto);
            $nota->registrado_por = $actor->id;
            $nota->save();
            AuditLog::record('nota_estudiante_agregada', NotaEstudiante::class, $nota->id, ['estudiante' => $estudiante->id], $actor->id);
            $nota->setRelation('autor', $actor);

            return $this->representar($nota);
        });
    }
}
