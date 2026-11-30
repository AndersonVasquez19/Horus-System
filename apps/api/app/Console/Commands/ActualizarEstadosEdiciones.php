<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\EstadosAutomaticosEdiciones;
use Illuminate\Console\Command;

/** Pasa las ediciones a «en curso» y a «cerrada» según sus fechas. Apagado por defecto (`academico.ediciones_estados_auto`). */
class ActualizarEstadosEdiciones extends Command
{
    protected $signature = 'horus:ediciones-estados {--simular : Muestra qué cambiaría sin escribir nada}';

    protected $description = 'Actualiza el estado de las ediciones según sus fechas de inicio y fin';

    public function handle(EstadosAutomaticosEdiciones $estados): int
    {
        $simular = (bool) $this->option('simular');
        if (! $simular && config('academico.ediciones_estados_auto.activo') !== true) {
            $this->info('Los estados automáticos de ediciones están desactivados (EDICIONES_ESTADOS_AUTO_ENABLED). Usa --simular para previsualizar.');

            return self::SUCCESS;
        }

        $cambios = $estados->ejecutar($simular);
        if ($cambios === []) {
            $this->info('No hay ediciones que cambiar.');

            return self::SUCCESS;
        }

        $this->table(['Edición', 'De', 'A'], array_map(fn (array $c): array => [$c['codigo'], $c['de'], $c['a']], $cambios));
        $this->info($simular ? count($cambios).' cambio(s) pendientes. No se escribió nada.' : count($cambios).' cambio(s) aplicados.');

        return self::SUCCESS;
    }
}
