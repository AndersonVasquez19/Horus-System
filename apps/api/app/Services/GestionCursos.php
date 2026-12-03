<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Curso;
use App\Support\AuditoriaAcademica;
use App\Support\Entrada;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Operaciones transaccionales del módulo de Cursos (extraídas de Admin\CursoController sin cambiar su
 * comportamiento). Las usan el panel Blade y la API de los paneles de apps/web.
 *
 * - La auditoría es siempre la última escritura de la transacción: si falla, la operación se revierte.
 * - Actualizar, archivar y restaurar releen la fila con `lockForUpdate()`.
 * - Archivar está prohibido mientras el curso tenga matrículas vigentes (`pendiente` o `pagada`).
 */
final class GestionCursos
{
    private const ESTADOS_VIGENTES = ['pendiente', 'pagada'];

    /** @param  array<string, mixed>  $datos  datos ya validados (StoreCursoRequest) */
    public function crear(array $datos, int $actor): Curso
    {
        $cuposMaximos = isset($datos['cupos_maximos'])
            ? Entrada::entero($datos['cupos_maximos'])
            : Entrada::entero(config('academico.cupos_maximos', 10));
        $datos['cupos_maximos'] = $cuposMaximos;
        $datos['cupos_disponibles'] = $cuposMaximos;

        return DB::transaction(function () use ($datos, $actor): Curso {
            $curso = Curso::create($datos);

            AuditoriaAcademica::registrarCreacion('curso_creado', $curso, AuditoriaAcademica::CURSO, $actor);

            return $curso;
        });
    }

    /**
     * No se puede reducir el cupo máximo por debajo de las matrículas no anuladas que ocupan cupo del curso (sin edición).
     *
     * @param  array<string, mixed>  $datos  datos ya validados (UpdateCursoRequest)
     */
    public function actualizar(Curso $curso, array $datos, int $actor): Curso
    {
        return DB::transaction(function () use ($curso, $datos, $actor): Curso {
            $bloqueado = Curso::query()->lockForUpdate()->findOrFail($curso->id);
            // Solo ocupan cupo del curso las matrículas sin edición: las de una edición descuentan el cupo de la edición.
            $matriculasActivas = $bloqueado->matriculas()->where('estado', '!=', 'anulada')->whereNull('convocatoria_id')->count();

            if (isset($datos['cupos_maximos'])) {
                $cuposMaximos = Entrada::entero($datos['cupos_maximos']);
                if ($cuposMaximos < $matriculasActivas) {
                    throw ValidationException::withMessages([
                        'cupos_maximos' => "No puedes reducir los cupos por debajo de las {$matriculasActivas} matrículas activas.",
                    ]);
                }
                $datos['cupos_disponibles'] = $cuposMaximos - $matriculasActivas;
            } else {
                unset($datos['cupos_maximos']);
            }

            // Un curso con convocatorias que admiten matrículas no se inactiva ni se archiva: primero se cierran o cancelan.
            if (($datos['estado'] ?? 'activo') !== 'activo' && $bloqueado->estado === 'activo') {
                $abiertas = $bloqueado->convocatorias()->whereIn('estado', \App\Models\Convocatoria::MATRICULABLES)->count();
                if ($abiertas > 0) {
                    throw ValidationException::withMessages([
                        'estado' => "El curso tiene {$abiertas} ".($abiertas === 1 ? 'convocatoria abierta o en curso' : 'convocatorias abiertas o en curso').': ciérralas o cancélalas antes de cambiar su estado.',
                    ]);
                }
            }

            $bloqueado->fill($datos);
            $diferencias = AuditoriaAcademica::diferencias($bloqueado, AuditoriaAcademica::CURSO);
            $bloqueado->save();

            AuditoriaAcademica::registrarActualizacion('curso_actualizado', $bloqueado, $diferencias, $actor);

            return $bloqueado;
        });
    }

    /**
     * Archivado lógico. Devuelve las matrículas vigentes que lo impidieron (0 si se archivó o si otra petición
     * ya lo había archivado: en ese caso no hay operación efectiva ni auditoría).
     */
    public function archivar(Curso $curso, int $actor): int
    {
        return DB::transaction(function () use ($curso, $actor): int {
            $bloqueado = Curso::query()->lockForUpdate()->find($curso->id);

            if ($bloqueado === null) {
                return 0;
            }

            $vigentes = $bloqueado->matriculas()->whereIn('estado', self::ESTADOS_VIGENTES)->count();
            if ($vigentes > 0) {
                return $vigentes;
            }

            // Tampoco con ediciones que todavía admiten matrículas (aunque estén vacías): quedarían abiertas sin curso.
            $abiertas = $bloqueado->convocatorias()->whereIn('estado', \App\Models\Convocatoria::MATRICULABLES)->count();
            abort_if($abiertas > 0, 409, 'El curso tiene convocatorias abiertas o en curso: ciérralas o cancélalas antes de archivarlo.');

            $bloqueado->delete();

            AuditoriaAcademica::registrarOperacion('curso_archivado', $bloqueado, 'archivado_logico', $actor);

            return 0;
        });
    }

    public function restaurar(int|string $curso, int $actor): Curso
    {
        return DB::transaction(function () use ($curso, $actor): Curso {
            $bloqueado = Curso::withTrashed()->lockForUpdate()->findOrFail($curso);

            // Restaurar un curso no archivado no es una operación efectiva: no se audita (evita duplicados).
            if ($bloqueado->trashed()) {
                $bloqueado->restore();

                AuditoriaAcademica::registrarOperacion('curso_restaurado', $bloqueado, 'restauracion', $actor);
            }

            return $bloqueado;
        });
    }

    public static function mensajeMatriculasVigentes(int $vigentes): string
    {
        return 'No se puede archivar el curso: tiene '.$vigentes.' matrícula(s) vigente(s). Anúlalas primero para liberar sus cupos.';
    }
}
