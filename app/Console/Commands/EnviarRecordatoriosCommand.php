<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\NotificacionInterna;
use App\Models\ObligacionPago;
use App\Models\Reclamacion;
use Illuminate\Console\Command;

final class EnviarRecordatoriosCommand extends Command
{
    protected $signature = 'horus:recordatorios';

    protected $description = 'Genera alertas internas diarias de deudas vencidas y reclamaciones próximas a vencer';

    public function handle(): int
    {
        if (! config('academico.recordatorios_internos_enabled', true)) {
            $this->info('Recordatorios internos desactivados.');

            return self::SUCCESS;
        }

        $hoy = now('America/Lima')->toDateString();
        $generadas = 0;

        $deudasVencidas = ObligacionPago::query()
            ->whereIn('estado', ['pendiente', 'parcial'])
            ->whereDate('fecha_vencimiento', '<', $hoy)
            ->count();

        if ($deudasVencidas > 0) {
            $titulo = "Deudas vencidas ({$hoy})";
            if (! NotificacionInterna::query()->where('titulo', $titulo)->exists()) {
                NotificacionInterna::create([
                    'tipo' => 'alerta',
                    'titulo' => $titulo,
                    'mensaje' => "Existen {$deudasVencidas} obligación(es) de pago vencidas pendientes de gestión.",
                    'enlace' => '/admin/matriculas?estado=pendiente',
                    'audiencia' => 'admin',
                ]);
                $generadas++;
            }
        }

        $limiteProximo = now('America/Lima')->addDays(3)->toDateString();
        $reclamacionesUrgentes = Reclamacion::query()
            ->whereIn('estado', ['recibida', 'en_revision'])
            ->whereDate('fecha_limite', '<=', $limiteProximo)
            ->count();

        if ($reclamacionesUrgentes > 0) {
            $titulo = "Reclamaciones por vencer ({$hoy})";
            if (! NotificacionInterna::query()->where('titulo', $titulo)->exists()) {
                NotificacionInterna::create([
                    'tipo' => 'reclamacion',
                    'titulo' => $titulo,
                    'mensaje' => "Hay {$reclamacionesUrgentes} hoja(s) del Libro de Reclamaciones con plazo próximo o vencido.",
                    'enlace' => '/admin/reclamaciones',
                    'audiencia' => 'admin',
                ]);
                $generadas++;
            }
        }

        $this->info("Recordatorios procesados: {$generadas} notificación(es) nueva(s).");

        return self::SUCCESS;
    }
}
