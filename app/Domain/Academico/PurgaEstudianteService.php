<?php

declare(strict_types=1);

namespace App\Domain\Academico;

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Support\Auditoria;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

final class PurgaEstudianteService
{
    public function purgar(Estudiante $estudiante, int $userId): void
    {
        DB::transaction(function () use ($estudiante, $userId): void {
            /** @var Estudiante $est */
            $est = Estudiante::withTrashed()->lockForUpdate()->findOrFail($estudiante->id);

            $matriculas = Matricula::withTrashed()
                ->where('estudiante_id', $est->id)
                ->with(['obligacion.transacciones.comprobantes'])
                ->get();

            foreach ($matriculas as $matricula) {
                if (! $matricula->trashed() && in_array($matricula->estado, ['pendiente', 'pagada'], true)) {
                    $conv = Convocatoria::query()->lockForUpdate()->find($matricula->convocatoria_id);
                    if ($conv !== null && $conv->cupos_ocupados > 0) {
                        $conv->decrement('cupos_ocupados');
                    }
                }

                if ($matricula->obligacion !== null) {
                    foreach ($matricula->obligacion->transacciones as $tx) {
                        foreach ($tx->comprobantes as $comp) {
                            Storage::disk('local')->delete($comp->ruta);
                        }
                    }
                }

                Certificado::query()->where('matricula_id', $matricula->id)->delete();
                $matricula->forceDelete();
            }

            $dni = $est->dni;
            $id = $est->id;
            $est->forceDelete();

            Auditoria::registrar('estudiante_purgado', 'estudiante', $id, "Estudiante DNI {$dni} y todo su historial eliminados definitivamente.", userId: $userId);
        });
    }
}
