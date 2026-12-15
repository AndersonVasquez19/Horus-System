<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Support\AuditoriaAcademica;
use Illuminate\Support\Facades\DB;

/**
 * Operaciones transaccionales del módulo de Estudiantes (extraídas de Admin\EstudianteController sin cambiar
 * su comportamiento). Las usan el panel Blade y la API de los paneles de apps/web.
 *
 * - La auditoría es siempre la última escritura de la transacción: si falla, la operación se revierte.
 * - Actualizar, eliminar y restaurar releen la fila con `lockForUpdate()`.
 * - Eliminar borra de verdad y está prohibido mientras el estudiante tenga matrículas vigentes (`pendiente` o
 *   `pagada`), evaluado bajo el bloqueo del estudiante: seguiría ocupando cupos de sus cursos.
 * - «Restaurar» solo sirve para los que se ocultaron antes de ese cambio.
 */
final class GestionEstudiantes
{
    public function __construct(private readonly PurgaEstudiante $purga, private readonly ComprobantesPago $comprobantes) {}

    /** Estados de matrícula que ocupan cupo e impiden eliminar al estudiante. */
    private const ESTADOS_VIGENTES = ['pendiente', 'pagada'];

    /**
     * @param  array<string, mixed>  $datos  datos ya validados (StoreEstudianteRequest)
     */
    public function crear(array $datos, int $actor): Estudiante
    {
        return DB::transaction(function () use ($datos, $actor): Estudiante {
            $estudiante = Estudiante::create($datos);

            AuditoriaAcademica::registrarCreacion('estudiante_creado', $estudiante, AuditoriaAcademica::ESTUDIANTE, $actor);

            return $estudiante;
        });
    }

    /**
     * @param  array<string, mixed>  $datos  datos ya validados (UpdateEstudianteRequest)
     */
    public function actualizar(Estudiante $estudiante, array $datos, int $actor): Estudiante
    {
        return DB::transaction(function () use ($estudiante, $datos, $actor): Estudiante {
            // Se relee la fila bajo bloqueo para que «antes» sea el valor real y no el del enlace de ruta.
            $bloqueado = Estudiante::query()->lockForUpdate()->findOrFail($estudiante->id);
            $bloqueado->fill($datos);
            $diferencias = AuditoriaAcademica::diferencias($bloqueado, AuditoriaAcademica::ESTUDIANTE);
            $bloqueado->save();

            AuditoriaAcademica::registrarActualizacion('estudiante_actualizado', $bloqueado, $diferencias, $actor);

            return $bloqueado;
        });
    }

    /**
     * Borrado definitivo, con todo su historial (matrículas, pagos, comprobantes y certificados); alcanza también a
     * los que ya estaban ocultos. Devuelve el número de matrículas vigentes que lo impidieron (0 si se borró o si otra
     * petición ya lo había hecho: en ese caso no hay operación efectiva ni auditoría).
     */
    public function eliminar(Estudiante $estudiante, int $actor): int
    {
        return DB::transaction(function () use ($estudiante, $actor): int {
            // Mismo orden de bloqueo que las matrículas: cursos, estudiante, matrículas.
            $cursos = Matricula::withTrashed()->where('estudiante_id', $estudiante->id)->pluck('curso_id');
            Curso::withTrashed()->whereIn('id', $cursos)->orderBy('id')->lockForUpdate()->get(['id']);

            $bloqueado = Estudiante::withTrashed()->lockForUpdate()->find($estudiante->id);

            if ($bloqueado === null) {
                return 0;
            }

            Matricula::withTrashed()->where('estudiante_id', $bloqueado->id)->orderBy('id')->lockForUpdate()->get(['id']);

            $vigentes = $bloqueado->matriculas()->whereIn('estado', self::ESTADOS_VIGENTES)->count();
            if ($vigentes > 0) {
                return $vigentes;
            }

            $comprobantes = $this->purga->ejecutar($bloqueado->id);
            DB::afterCommit(function () use ($comprobantes): void {
                foreach ($comprobantes as $ruta) {
                    $this->comprobantes->borrar($ruta);
                }
            });

            AuditoriaAcademica::registrarOperacion('estudiante_eliminado', $bloqueado, 'eliminacion_definitiva', $actor);

            return 0;
        });
    }

    /** Restaurar un estudiante no eliminado no es una operación efectiva: no se audita (evita duplicados). */
    public function restaurar(int|string $estudianteId, int $actor): Estudiante
    {
        return DB::transaction(function () use ($estudianteId, $actor): Estudiante {
            $bloqueado = Estudiante::withTrashed()->lockForUpdate()->findOrFail($estudianteId);

            if (! $bloqueado->trashed()) {
                return $bloqueado;
            }

            $bloqueado->restore();

            AuditoriaAcademica::registrarOperacion('estudiante_restaurado', $bloqueado, 'restauracion', $actor);

            return $bloqueado;
        });
    }

    public static function mensajeMatriculasVigentes(int $vigentes): string
    {
        return 'No se puede eliminar al estudiante: tiene '.$vigentes.' matrícula(s) vigente(s). Anúlalas primero para liberar sus cupos.';
    }
}
