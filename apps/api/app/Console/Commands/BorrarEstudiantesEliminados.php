<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Estudiante;
use App\Models\User;
use App\Services\GestionEstudiantes;
use Illuminate\Console\Command;

/**
 * Limpieza de un solo uso: borra definitivamente, con todo su historial, a los estudiantes que quedaron ocultos cuando
 * «eliminar» todavía no borraba. Simula por defecto y no imprime datos personales.
 */
final class BorrarEstudiantesEliminados extends Command
{
    protected $signature = 'horus:borrar-estudiantes-eliminados
        {--aplicar : Borra de verdad (sin esto solo se cuenta)}
        {--confirmo : Confirma que hay un respaldo de la base: no se puede deshacer}';

    protected $description = 'Borra definitivamente a los estudiantes eliminados antes del borrado real (simula por defecto).';

    public function handle(GestionEstudiantes $gestion): int
    {
        $ocultos = Estudiante::onlyTrashed()->orderBy('id')->get();
        $this->line('Estudiantes ocultos: '.$ocultos->count());

        if (! $this->option('aplicar')) {
            $this->line('SIMULACIÓN: no se borró nada. Para borrarlos: --aplicar --confirmo');

            return self::SUCCESS;
        }
        if (! $this->option('confirmo')) {
            $this->error('Para borrar hace falta --confirmo (respalda antes la base: no se puede deshacer).');

            return self::FAILURE;
        }

        // La auditoría exige un autor: queda a nombre del primer administrador.
        $administrador = User::role('admin')->orderBy('id')->first();
        if ($administrador === null) {
            $this->error('No hay ningún administrador.');

            return self::FAILURE;
        }

        $borrados = 0;
        foreach ($ocultos as $estudiante) {
            $vigentes = $gestion->eliminar($estudiante, $administrador->id);
            if ($vigentes > 0) {
                $this->warn("El estudiante #{$estudiante->id} tiene matrículas vigentes: no se borró.");

                continue;
            }
            $borrados++;
        }
        $this->info('Borrados: '.$borrados);

        return self::SUCCESS;
    }
}
