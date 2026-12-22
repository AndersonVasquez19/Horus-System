<?php

declare(strict_types=1);

namespace App\Domain\Certificados;

use App\Jobs\EnviarCorreoAvisoJob;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Support\Auditoria;
use App\Support\SecuenciaCodigo;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CertificadoService
{
    /** @return array{elegible: bool, motivos: list<string>} */
    public function evaluarElegibilidad(Matricula $matricula): array
    {
        $motivos = [];

        if ($matricula->estado === 'anulada') {
            $motivos[] = 'La matrícula está anulada.';
        }

        $obligacion = $matricula->obligacion;
        if ($obligacion !== null && bccomp(number_format((float) $obligacion->saldo_pendiente, 2, '.', ''), '0.00', 2) > 0) {
            $motivos[] = 'La matrícula tiene saldo pendiente de S/ '.$obligacion->saldo_pendiente.'.';
        }

        $emitido = Certificado::query()
            ->where('matricula_id', $matricula->id)
            ->where('estado', 'emitido')
            ->exists();

        if ($emitido) {
            $motivos[] = 'Ya existe un certificado vigente para esta matrícula.';
        }

        return [
            'elegible' => $motivos === [],
            'motivos' => $motivos,
        ];
    }

    public function emitir(Matricula $matricula, int $userId): Certificado
    {
        return DB::transaction(function () use ($matricula, $userId): Certificado {
            $matricula->load(['estudiante', 'curso', 'obligacion']);
            $evaluacion = $this->evaluarElegibilidad($matricula);

            if (! $evaluacion['elegible']) {
                throw ValidationException::withMessages(['matricula' => implode(' ', $evaluacion['motivos'])]);
            }

            $cert = Certificado::create([
                'codigo' => SecuenciaCodigo::siguiente('CERT', 'certificados'),
                'matricula_id' => $matricula->id,
                'estudiante_id' => $matricula->estudiante_id,
                'curso_id' => $matricula->curso_id,
                'estudiante_nombre' => $matricula->estudiante->nombre_completo,
                'estudiante_dni' => $matricula->estudiante->dni,
                'curso_nombre' => $matricula->curso->nombre,
                'duracion_horas' => $matricula->curso->duracion_horas,
                'fecha_emision' => now('America/Lima')->toDateString(),
                'estado' => 'emitido',
                'emitido_por' => $userId,
            ]);

            Auditoria::registrar('certificado_emitido', 'certificado', $cert->id, "Certificado {$cert->codigo} emitido.", userId: $userId);

            $email = $matricula->estudiante->email;
            if ((bool) config('academico.certificado_mail_enabled', false) && $email !== null && $email !== '') {
                EnviarCorreoAvisoJob::dispatch(
                    'certificado_emitido',
                    $email,
                    $cert->id,
                    "certificado-emitido-{$cert->id}"
                );
            }

            return $cert;
        });
    }

    public function anular(Certificado $certificado, string $motivo, int $userId): Certificado
    {
        if ($certificado->estado === 'anulado') {
            return $certificado;
        }

        $certificado->update([
            'estado' => 'anulado',
            'motivo_anulacion' => $motivo,
            'anulado_at' => now(),
            'anulado_por' => $userId,
        ]);

        Auditoria::registrar('certificado_anulado', 'certificado', $certificado->id, "Certificado {$certificado->codigo} anulado: {$motivo}", userId: $userId);

        $certificado->loadMissing('estudiante');
        $email = $certificado->estudiante?->email;
        if ((bool) config('academico.certificado_mail_enabled', false) && $email !== null && $email !== '') {
            EnviarCorreoAvisoJob::dispatch(
                'certificado_anulado',
                $email,
                $certificado->id,
                "certificado-anulado-{$certificado->id}"
            );
        }

        return $certificado->fresh() ?? $certificado;
    }
}
