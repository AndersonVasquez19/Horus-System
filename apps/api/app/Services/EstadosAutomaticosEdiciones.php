<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Estados automáticos de ediciones (auditoría de las secciones académicas, 30/11/2026), con días de calendario de Lima:
 *  - `abierta` → `en_curso` desde el día de inicio;
 *  - `en_curso` → `cerrada` cuando pasan los días de margen desde el fin (para registrar cobros y datos rezagados).
 *
 * Nunca toca ediciones en borrador, cerradas ni canceladas. Cada cambio vuelve a comprobar la fila bajo bloqueo, avanza la
 * revisión (invalida formularios abiertos) y se audita como automático, sin usuario.
 *
 * @phpstan-type Cambio array{codigo: string, de: string, a: string}
 */
final class EstadosAutomaticosEdiciones
{
    /** @return list<Cambio> */
    public function ejecutar(bool $simular = false): array
    {
        $hoy = HoraLocal::hoy();
        $margen = max(0, Entrada::entero(config('academico.ediciones_estados_auto.dias_para_cerrar', 7), 7));
        $limiteCierre = CarbonImmutable::parse($hoy)->subDays($margen)->toDateString();

        $aIniciar = Convocatoria::query()->where('estado', 'abierta')->whereDate('fecha_inicio', '<=', $hoy)->orderBy('id')->get();
        $cambios = [];
        /** @var array<int, true> $iniciadas */
        $iniciadas = [];
        foreach ($aIniciar as $edicion) {
            if ($simular || $this->cambiar($edicion->id, 'abierta', 'en_curso', fn (Builder $q) => $q->whereDate('fecha_inicio', '<=', $hoy))) {
                $cambios[] = ['codigo' => $edicion->codigo, 'de' => 'abierta', 'a' => 'en_curso'];
                $iniciadas[$edicion->id] = true;
            }
        }

        // En la simulación, las que se iniciarían también pueden quedar listas para cerrar en la misma ejecución.
        $aCerrar = Convocatoria::query()
            ->whereDate('fecha_fin', '<=', $limiteCierre)
            ->where(function (Builder $q) use ($simular, $iniciadas): void {
                $q->where('estado', 'en_curso');
                if ($simular && $iniciadas !== []) {
                    $q->orWhereIn('id', array_keys($iniciadas));
                }
            })
            ->orderBy('id')
            ->get();
        foreach ($aCerrar as $edicion) {
            if ($simular || $this->cambiar($edicion->id, 'en_curso', 'cerrada', fn (Builder $q) => $q->whereDate('fecha_fin', '<=', $limiteCierre))) {
                $cambios[] = ['codigo' => $edicion->codigo, 'de' => 'en_curso', 'a' => 'cerrada'];
            }
        }

        return $cambios;
    }

    /** @param callable(Builder<Convocatoria>): mixed $condicion */
    private function cambiar(int $id, string $desde, string $hacia, callable $condicion): bool
    {
        return DB::transaction(function () use ($id, $desde, $hacia, $condicion): bool {
            $consulta = Convocatoria::query()->whereKey($id)->where('estado', $desde);
            $condicion($consulta);
            $edicion = $consulta->lockForUpdate()->first();
            if ($edicion === null) {
                return false;
            }

            $edicion->estado = $hacia;
            $edicion->revision++;
            $edicion->save();
            AuditLog::record(
                $hacia === 'cerrada' ? 'convocatoria_cerrada' : 'convocatoria_estado_cambiado',
                Convocatoria::class,
                $edicion->id,
                ['revision' => $edicion->revision, 'anterior' => $desde, 'estado' => $hacia, 'automatico' => true],
            );

            return true;
        });
    }
}
