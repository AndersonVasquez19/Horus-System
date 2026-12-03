<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\Convocatoria;
use App\Models\Curso;
use Illuminate\Support\Str;

/**
 * Convocatoria lista para matricular. Desde el 03/12/2026 toda matrícula nueva exige una convocatoria
 * (`StoreMatriculaRequest`: «Debes seleccionar una convocatoria abierta con cupos disponibles») y el cupo se descuenta de
 * ella, no del curso. Las matrículas históricas sin convocatoria siguen usando el cupo del curso al reactivarse o restaurarse.
 */
trait CreaConvocatorias
{
    private static int $secuenciaConvocatorias = 0;

    protected function convocatoriaPara(Curso $curso, int $cupos = 10, string $estado = 'abierta', ?int $maximo = null): Convocatoria
    {
        $convocatoria = new Convocatoria([
            'nombre' => null,
            'modalidad' => 'virtual',
            'fecha_inicio' => now('America/Lima')->subDays(5)->toDateString(),
            'fecha_fin' => now('America/Lima')->addDays(60)->toDateString(),
            'cupos_maximos' => $maximo ?? max($cupos, 1),
        ]);
        $convocatoria->identificador = (string) Str::uuid();
        $convocatoria->codigo = 'CNV-T-'.str_pad((string) ++self::$secuenciaConvocatorias, 5, '0', STR_PAD_LEFT);
        $convocatoria->curso_id = $curso->id;
        $convocatoria->estado = $estado;
        $convocatoria->cupos_disponibles = $cupos;
        $convocatoria->revision = 1;
        $convocatoria->save();

        return $convocatoria;
    }

    /** Identificador de una convocatoria abierta del curso: la primera vigente que tenga o una nueva con 10 cupos. */
    protected function convocatoriaAbiertaDe(Curso $curso): string
    {
        $existente = Convocatoria::query()->where('curso_id', $curso->id)->whereIn('estado', Convocatoria::MATRICULABLES)
            ->where('cupos_disponibles', '>', 0)->orderBy('id')->first();

        return ($existente ?? $this->convocatoriaPara($curso))->identificador;
    }
}
