<?php

declare(strict_types=1);

namespace App\Domain\Academico;

use App\Domain\Finanzas\FinanzasService;
use App\Jobs\EnviarCorreoAvisoJob;
use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Support\Auditoria;
use App\Support\SecuenciaCodigo;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class MatriculaService
{
    public function __construct(private readonly FinanzasService $finanzas) {}

    /**
     * @param  array{estudiante_id: int, curso_id: int, convocatoria_id: int, fecha_matricula: string, monto_total?: numeric-string|float|int|null}  $datos
     */
    public function crear(array $datos, int $userId): Matricula
    {
        return DB::transaction(function () use ($datos, $userId): Matricula {
            /** @var Curso $curso */
            $curso = Curso::query()->lockForUpdate()->findOrFail($datos['curso_id']);
            if ($curso->estado !== 'activo') {
                throw ValidationException::withMessages(['curso_id' => 'El curso no está activo.']);
            }

            /** @var Convocatoria $conv */
            $conv = Convocatoria::query()->lockForUpdate()->findOrFail($datos['convocatoria_id']);
            if ($conv->curso_id !== $curso->id) {
                throw ValidationException::withMessages(['convocatoria_id' => 'La convocatoria no pertenece al curso seleccionado.']);
            }
            if (! in_array($conv->estado, ['abierta', 'en_curso'], true)) {
                throw ValidationException::withMessages(['convocatoria_id' => 'La convocatoria debe estar abierta o en curso.']);
            }
            if ($conv->cupos_ocupados >= $conv->cupos_maximos) {
                throw ValidationException::withMessages(['convocatoria_id' => 'La convocatoria no tiene cupos disponibles.']);
            }

            /** @var Estudiante $estudiante */
            $estudiante = Estudiante::query()->lockForUpdate()->findOrFail($datos['estudiante_id']);
            if ($estudiante->estado !== 'activo') {
                throw ValidationException::withMessages(['estudiante_id' => 'El estudiante no está activo.']);
            }

            $duplicada = Matricula::query()
                ->where('estudiante_id', $estudiante->id)
                ->where('curso_id', $curso->id)
                ->whereIn('estado', ['pendiente', 'pagada'])
                ->exists();

            if ($duplicada) {
                throw ValidationException::withMessages(['estudiante_id' => 'El estudiante ya tiene una matrícula vigente en este curso.']);
            }

            $montoTotal = isset($datos['monto_total'])
                ? number_format((float) $datos['monto_total'], 2, '.', '')
                : number_format((float) $curso->precio, 2, '.', '');

            $matricula = Matricula::create([
                'codigo' => SecuenciaCodigo::siguiente('MAT', 'matriculas'),
                'estudiante_id' => $estudiante->id,
                'curso_id' => $curso->id,
                'convocatoria_id' => $conv->id,
                'fecha_matricula' => $datos['fecha_matricula'],
                'monto_total' => $montoTotal,
                'monto_pagado' => '0.00',
                'estado' => 'pendiente',
                'registrado_por' => $userId,
            ]);

            $conv->increment('cupos_ocupados');

            $this->finanzas->crearObligacionParaMatricula($matricula);

            Auditoria::registrar('matricula_creada', 'matricula', $matricula->id, "Matrícula {$matricula->codigo} creada.", userId: $userId);

            if ((bool) config('academico.matricula_mail_enabled', false) && $estudiante->email !== null && $estudiante->email !== '') {
                EnviarCorreoAvisoJob::dispatch(
                    'matricula_bienvenida',
                    $estudiante->email,
                    (string) $matricula->id,
                    "matricula-bienvenida-{$matricula->id}"
                );
            }

            return $matricula->fresh(['estudiante', 'curso', 'convocatoria', 'obligacion']) ?? $matricula;
        });
    }

    public function anular(Matricula $matricula, string $motivo, int $userId): Matricula
    {
        return DB::transaction(function () use ($matricula, $motivo, $userId): Matricula {
            /** @var Convocatoria $conv */
            $conv = Convocatoria::query()->lockForUpdate()->findOrFail($matricula->convocatoria_id);
            /** @var Matricula $mat */
            $mat = Matricula::query()->lockForUpdate()->findOrFail($matricula->id);

            if ($mat->estado === 'anulada') {
                return $mat;
            }

            $mat->update([
                'estado' => 'anulada',
                'motivo_anulacion' => $motivo,
                'anulada_at' => now(),
            ]);

            if ($conv->cupos_ocupados > 0) {
                $conv->decrement('cupos_ocupados');
            }

            if ($mat->obligacion !== null && $mat->obligacion->estado !== 'anulada') {
                $mat->obligacion->update(['estado' => 'anulada']);
            }

            Certificado::query()
                ->where('matricula_id', $mat->id)
                ->where('estado', 'emitido')
                ->update([
                    'estado' => 'anulado',
                    'motivo_anulacion' => 'Matrícula anulada: '.$motivo,
                    'anulado_at' => now(),
                    'anulado_por' => $userId,
                ]);

            Auditoria::registrar('matricula_anulada', 'matricula', $mat->id, "Matrícula {$mat->codigo} anulada: {$motivo}", userId: $userId);

            return $mat->fresh(['estudiante', 'curso', 'convocatoria', 'obligacion']) ?? $mat;
        });
    }
}
