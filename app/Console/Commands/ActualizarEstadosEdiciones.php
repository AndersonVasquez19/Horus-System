<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Convocatoria;
use Illuminate\Console\Command;

final class ActualizarEstadosEdiciones extends Command
{
    protected $signature = 'horus:ediciones-estados';

    protected $description = 'Actualiza automáticamente estados de ediciones según la fecha de Cajamarca';

    public function handle(): int
    {
        if (! config('academico.ediciones_estados_auto.activo', false)) {
            $this->info('Actualización automática desactivada.');

            return self::SUCCESS;
        }

        $hoy = now('America/Lima')->toDateString();

        $enCurso = Convocatoria::query()
            ->where('estado', 'abierta')
            ->whereDate('fecha_inicio', '<=', $hoy)
            ->whereDate('fecha_fin', '>=', $hoy)
            ->update(['estado' => 'en_curso']);

        $finalizadas = Convocatoria::query()
            ->whereIn('estado', ['abierta', 'en_curso'])
            ->whereDate('fecha_fin', '<', $hoy)
            ->update(['estado' => 'finalizada']);

        $this->info("Ediciones actualizadas: {$enCurso} en curso, {$finalizadas} finalizadas.");

        return self::SUCCESS;
    }
}
