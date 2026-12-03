<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Matricula;

/**
 * Regla única de elegibilidad para emitir un certificado. Una sola fuente para la emisión individual, el lote y la vista previa del
 * panel. La asistencia y las notas se retiraron (docs/retiro-sesiones-asistencia-calificaciones.md).
 *
 * Requisitos (cada incumplimiento es un bloqueo con código estable; regla estricta aprobada el 30/11/2026):
 *  - `edicion`: la matrícula pertenece a una edición en borrador o cancelada.
 *  - `sin_cobro`: la matrícula no tiene una obligación de pago vigente, así que no consta que esté pagada.
 *  - `deuda`: la obligación vigente tiene saldo sin confirmar. Un pago pendiente de confirmar no cuenta como pagado.
 *  - `acta`: solo si `academico.certificado_exige_acta_cerrada=true` (apagado por defecto): la edición debe estar en estado `cerrada`.
 *
 * Un administrador puede emitir pese a los bloqueos con un motivo (queda en el certificado y en la auditoría).
 *
 * Lee las relaciones `convocatoria` y `obligacionPago.transacciones` de la matrícula recibida: quien emite o procesa un lote
 * las carga antes (bajo bloqueo o en una sola consulta).
 *
 * @phpstan-type Bloqueo array{codigo: string, mensaje: string}
 */
class ElegibilidadCertificado
{
    /** @var array<string, string> Estados de edición que no admiten certificados. */
    private const EDICIONES_SIN_CERTIFICADO = ['borrador' => 'está en borrador', 'cancelada' => 'fue cancelada'];

    public function __construct(private readonly GestionPagos $pagos) {}

    /**
     * @return list<Bloqueo>
     */
    public function bloqueos(Matricula $matricula): array
    {
        $bloqueos = [];
        $edicion = $matricula->convocatoria;

        if ($edicion !== null && isset(self::EDICIONES_SIN_CERTIFICADO[$edicion->estado])) {
            $bloqueos[] = ['codigo' => 'edicion', 'mensaje' => 'La convocatoria '.self::EDICIONES_SIN_CERTIFICADO[$edicion->estado].'.'];
        }

        $obligacion = $matricula->obligacionPago;
        if ($obligacion === null) {
            $bloqueos[] = ['codigo' => 'sin_cobro', 'mensaje' => 'La matrícula no tiene un cobro registrado, así que no consta que esté pagada.'];
        } else {
            $saldos = $this->pagos->saldos($obligacion);
            $saldo = max(0, $saldos['total'] - $saldos['confirmado']);
            if ($saldo > 0) {
                $bloqueos[] = ['codigo' => 'deuda', 'mensaje' => 'La matrícula tiene un saldo pendiente de S/ '.GestionPagos::formato($saldo).' en su obligación de pago.'];
            }
        }

        if (config('academico.certificado_exige_acta_cerrada') === true && $edicion?->estado !== 'cerrada') {
            $bloqueos[] = ['codigo' => 'acta', 'mensaje' => 'La convocatoria todavía no está cerrada.'];
        }

        return $bloqueos;
    }
}
