<?php

declare(strict_types=1);

namespace App\Domain\Reclamaciones;

use App\Jobs\EnviarCorreoAvisoJob;
use App\Models\NotificacionInterna;
use App\Models\Reclamacion;
use App\Models\ReclamacionHistorial;
use App\Support\SecuenciaCodigo;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class ReclamacionService
{
    public function sumarDiasHabiles(CarbonImmutable $fecha, int $dias): CarbonImmutable
    {
        $actual = $fecha;
        $restantes = $dias;
        while ($restantes > 0) {
            $actual = $actual->addDay();
            if (! $actual->isWeekend()) {
                $restantes--;
            }
        }

        return $actual;
    }

    /** @param array<string, mixed> $datos */
    public function registrarPublica(array $datos, string $ip): Reclamacion
    {
        return DB::transaction(function () use ($datos, $ip): Reclamacion {
            $codigo = SecuenciaCodigo::siguiente('REC', 'reclamaciones');
            $plazoRaw = config('reclamaciones.plazo_dias_habiles', 15);
            $plazoDias = is_numeric($plazoRaw) ? (int) $plazoRaw : 15;
            $limite = $this->sumarDiasHabiles(CarbonImmutable::now('America/Lima'), $plazoDias);

            $reclamacion = Reclamacion::create([
                'codigo' => $codigo,
                'tipo' => $datos['tipo'],
                'consumidor_nombre' => $datos['consumidor_nombre'],
                'consumidor_documento_tipo' => $datos['consumidor_documento_tipo'] ?? 'DNI',
                'consumidor_documento' => $datos['consumidor_documento'],
                'consumidor_email' => $datos['consumidor_email'],
                'consumidor_telefono' => $datos['consumidor_telefono'] ?? null,
                'consumidor_direccion' => $datos['consumidor_direccion'] ?? null,
                'es_menor' => (bool) ($datos['es_menor'] ?? false),
                'apoderado_nombre' => $datos['apoderado_nombre'] ?? null,
                'bien_tipo' => $datos['bien_tipo'],
                'monto_reclamado' => $datos['monto_reclamado'] ?? null,
                'bien_descripcion' => $datos['bien_descripcion'],
                'detalle' => $datos['detalle'],
                'pedido' => $datos['pedido'],
                'estado' => 'recibida',
                'fecha_limite' => $limite->toDateString(),
                'ip_hash' => hash_hmac('sha256', $ip, is_string($key = config('app.key')) ? $key : ''),
            ]);

            ReclamacionHistorial::create([
                'reclamacion_id' => $reclamacion->id,
                'user_id' => null,
                'accion' => 'creada',
                'nota' => 'Hoja registrada desde el Libro de Reclamaciones virtual.',
                'created_at' => now(),
            ]);

            NotificacionInterna::create([
                'tipo' => 'reclamacion',
                'titulo' => "Nueva hoja {$codigo}",
                'mensaje' => "Se registró un {$reclamacion->tipo} con plazo hasta el {$limite->format('d/m/Y')}.",
                'enlace' => "/admin/reclamaciones/{$reclamacion->identificador}",
                'audiencia' => 'admin',
            ]);

            if ((bool) config('reclamaciones.mail_enabled', false)) {
                EnviarCorreoAvisoJob::dispatch(
                    'reclamacion_acuse',
                    $reclamacion->consumidor_email,
                    $reclamacion->identificador,
                    "reclamacion-acuse-{$reclamacion->identificador}",
                    esAcuse: true
                );
            }

            return $reclamacion;
        });
    }
}
