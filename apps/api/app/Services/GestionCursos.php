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
        $datos['cupos_disponibles'] = $datos['cupos_maximos'];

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

            if ($datos['cupos_maximos'] < $matriculasActivas) {
                throw ValidationException::withMessages([
                    'cupos_maximos' => "No puedes reducir los cupos por debajo de las {$matriculasActivas} matrículas activas.",
                ]);
            }

            // Un curso con ediciones que admiten matrículas no se inactiva ni se archiva: primero se cierran o cancelan.
            if (($datos['estado'] ?? 'activo') !== 'activo' && $bloqueado->estado === 'activo') {
                $abiertas = $bloqueado->convocatorias()->whereIn('estado', \App\Models\Convocatoria::MATRICULABLES)->count();
                if ($abiertas > 0) {
                    throw ValidationException::withMessages([
                        'estado' => "El curso tiene {$abiertas} ".($abiertas === 1 ? 'edición abierta o en curso' : 'ediciones abiertas o en curso').': ciérralas o cancélalas antes de cambiar su estado.',
                    ]);
                }
            }

            $datos['cupos_disponibles'] = Entrada::entero($datos['cupos_maximos']) - $matriculasActivas;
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
            abort_if($abiertas > 0, 409, 'El curso tiene ediciones abiertas o en curso: ciérralas o cancélalas antes de archivarlo.');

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

    /** Duplica la definición del curso en estado inactivo, con código único y sin copiar el enlace de WhatsApp. */
    public function duplicar(Curso $origen, int $actor): Curso
    {
        $maxCupos = \App\Support\Entrada::entero(config('academico.cupos_maximos', 10));
        $cuposCopia = min(max(1, (int) $origen->cupos_maximos), $maxCupos);
        $codigoLimpio = trim($origen->codigo);
        $base = mb_substr($codigoLimpio, 0, 12);

        $nombre = trim($origen->nombre);
        $sufijoNombre = ' (copia)';
        if (mb_strlen($nombre) + mb_strlen($sufijoNombre) > 150) {
            $nombre = mb_substr($nombre, 0, 150 - mb_strlen($sufijoNombre));
        }

        for ($reintento = 0; $reintento < 5; $reintento++) {
            try {
                return DB::transaction(function () use ($origen, $actor, $base, $codigoLimpio, $nombre, $sufijoNombre, $cuposCopia, $reintento): Curso {
                    $candidato = $reintento === 0 ? $base.'-COPIA' : mb_substr($codigoLimpio, 0, 20 - strlen('-C'.($reintento + 1))).'-C'.($reintento + 1);
                    $intento = 2 + $reintento;
                    while (Curso::withTrashed()->where('codigo', $candidato)->exists()) {
                        $sufijo = '-C'.$intento;
                        $candidato = mb_substr($codigoLimpio, 0, 20 - strlen($sufijo)).$sufijo;
                        $intento++;
                    }

                    $copia = Curso::create([
                        'codigo' => $candidato,
                        'nombre' => $nombre.$sufijoNombre,
                        'descripcion' => $origen->descripcion,
                        'categoria' => $origen->categoria,
                        'duracion_horas' => $origen->duracion_horas,
                        'precio' => $origen->precio,
                        'modalidad' => $origen->modalidad,
                        'horario' => $origen->horario,
                        'enlace_grupo_whatsapp' => null,
                        'cupos_maximos' => $cuposCopia,
                        'cupos_disponibles' => $cuposCopia,
                        'estado' => 'inactivo',
                    ]);

                    AuditoriaAcademica::registrarCreacion('curso_creado', $copia, AuditoriaAcademica::CURSO, $actor);

                    return $copia;
                });
            } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
                if ($reintento === 4) {
                    throw $e;
                }
            }
        }

        throw new \RuntimeException('No se pudo generar un código único para duplicar el curso.');
    }
}
