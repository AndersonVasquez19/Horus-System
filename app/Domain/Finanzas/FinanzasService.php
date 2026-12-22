<?php

declare(strict_types=1);

namespace App\Domain\Finanzas;

use App\Models\Matricula;
use App\Models\ObligacionPago;
use App\Models\TransaccionPago;
use App\Support\Auditoria;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class FinanzasService
{
    public function crearObligacionParaMatricula(Matricula $matricula, ?string $concepto = null, ?string $fechaVencimiento = null): ObligacionPago
    {
        $existente = $matricula->obligacion;
        if ($existente !== null) {
            return $existente;
        }

        $total = number_format((float) $matricula->monto_total, 2, '.', '');

        return ObligacionPago::create([
            'matricula_id' => $matricula->id,
            'concepto' => $concepto ?: 'Matrícula '.$matricula->curso->nombre,
            'moneda' => 'PEN',
            'monto_total' => $total,
            'monto_pagado' => '0.00',
            'saldo_pendiente' => $total,
            'fecha_vencimiento' => $fechaVencimiento ?? now('America/Lima')->addDays(7)->toDateString(),
            'estado' => bccomp($total, '0.00', 2) === 0 ? 'pagada' : 'pendiente',
        ]);
    }

    /**
     * @param  array{metodo_pago_id: int, monto: numeric-string|float|int, referencia?: string|null, fecha_pago: string, observacion?: string|null, confirmar_ahora?: bool}  $datos
     */
    public function registrarPago(ObligacionPago $obligacion, array $datos, int $userId): TransaccionPago
    {
        return DB::transaction(function () use ($obligacion, $datos, $userId): TransaccionPago {
            /** @var ObligacionPago $ob */
            $ob = ObligacionPago::query()->lockForUpdate()->findOrFail($obligacion->id);

            if ($ob->estado === 'anulada') {
                throw ValidationException::withMessages(['obligacion' => 'La obligación está anulada.']);
            }

            $monto = number_format((float) $datos['monto'], 2, '.', '');
            if (bccomp($monto, '0.00', 2) <= 0) {
                throw ValidationException::withMessages(['monto' => 'El monto debe ser mayor a cero.']);
            }

            if (bccomp($monto, number_format((float) $ob->saldo_pendiente, 2, '.', ''), 2) > 0) {
                throw ValidationException::withMessages(['monto' => 'El monto supera el saldo pendiente de S/ '.$ob->saldo_pendiente.'.']);
            }

            $confirmar = (bool) ($datos['confirmar_ahora'] ?? false);

            $tx = TransaccionPago::create([
                'obligacion_id' => $ob->id,
                'metodo_pago_id' => $datos['metodo_pago_id'],
                'tipo' => 'pago',
                'monto' => $monto,
                'referencia' => $datos['referencia'] ?? null,
                'fecha_pago' => $datos['fecha_pago'],
                'estado' => $confirmar ? 'confirmado' : 'pendiente',
                'observacion' => $datos['observacion'] ?? null,
                'registrado_por' => $userId,
                'resuelto_por' => $confirmar ? $userId : null,
                'resuelto_at' => $confirmar ? now() : null,
            ]);

            if ($confirmar) {
                $this->recalcularObligacion($ob);
            }

            Auditoria::registrar(
                $confirmar ? 'pago_registrado_y_confirmado' : 'pago_registrado',
                'transaccion_pago',
                $tx->identificador,
                "Pago por S/ {$monto} registrado en obligación #{$ob->id}.",
                ['obligacion_id' => $ob->id, 'monto' => $monto],
                userId: $userId,
            );

            return $tx;
        });
    }

    public function confirmarTransaccion(TransaccionPago $transaccion, int $userId): TransaccionPago
    {
        return DB::transaction(function () use ($transaccion, $userId): TransaccionPago {
            /** @var TransaccionPago $tx */
            $tx = TransaccionPago::query()->lockForUpdate()->findOrFail($transaccion->id);
            if ($tx->estado !== 'pendiente' || $tx->tipo !== 'pago') {
                throw ValidationException::withMessages(['estado' => 'Solo se pueden confirmar pagos en estado pendiente.']);
            }

            /** @var ObligacionPago $ob */
            $ob = ObligacionPago::query()->lockForUpdate()->findOrFail($tx->obligacion_id);
            if (bccomp(number_format((float) $tx->monto, 2, '.', ''), number_format((float) $ob->saldo_pendiente, 2, '.', ''), 2) > 0) {
                throw ValidationException::withMessages(['monto' => 'Este pago supera el saldo pendiente actual.']);
            }

            $tx->update([
                'estado' => 'confirmado',
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ]);

            $this->recalcularObligacion($ob);

            Auditoria::registrar('pago_confirmado', 'transaccion_pago', $tx->identificador, "Pago confirmado S/ {$tx->monto}.", userId: $userId);

            return $tx->fresh() ?? $tx;
        });
    }

    public function rechazarTransaccion(TransaccionPago $transaccion, string $motivo, int $userId): TransaccionPago
    {
        return DB::transaction(function () use ($transaccion, $motivo, $userId): TransaccionPago {
            /** @var TransaccionPago $tx */
            $tx = TransaccionPago::query()->lockForUpdate()->findOrFail($transaccion->id);
            if ($tx->estado !== 'pendiente') {
                throw ValidationException::withMessages(['estado' => 'Solo se pueden rechazar pagos pendientes.']);
            }

            $tx->update([
                'estado' => 'rechazado',
                'motivo_rechazo' => $motivo,
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ]);

            Auditoria::registrar('pago_rechazado', 'transaccion_pago', $tx->identificador, "Pago rechazado: {$motivo}", userId: $userId);

            return $tx->fresh() ?? $tx;
        });
    }

    public function reversarTransaccion(TransaccionPago $transaccion, string $motivo, int $userId): TransaccionPago
    {
        return DB::transaction(function () use ($transaccion, $motivo, $userId): TransaccionPago {
            /** @var TransaccionPago $tx */
            $tx = TransaccionPago::query()->lockForUpdate()->findOrFail($transaccion->id);
            if ($tx->estado !== 'confirmado' || $tx->tipo !== 'pago') {
                throw ValidationException::withMessages(['estado' => 'Solo se pueden reversar pagos confirmados.']);
            }

            /** @var ObligacionPago $ob */
            $ob = ObligacionPago::query()->lockForUpdate()->findOrFail($tx->obligacion_id);

            $tx->update(['estado' => 'reversado']);

            $reverso = TransaccionPago::create([
                'obligacion_id' => $ob->id,
                'metodo_pago_id' => $tx->metodo_pago_id,
                'tipo' => 'reverso',
                'reversa_de_id' => $tx->id,
                'monto' => $tx->monto,
                'referencia' => $tx->referencia,
                'fecha_pago' => now('America/Lima')->toDateString(),
                'estado' => 'confirmado',
                'observacion' => 'Reverso compensatorio: '.$motivo,
                'registrado_por' => $userId,
                'resuelto_por' => $userId,
                'resuelto_at' => now(),
            ]);

            $this->recalcularObligacion($ob);

            Auditoria::registrar('pago_reversado', 'transaccion_pago', $tx->identificador, "Reverso por S/ {$tx->monto}: {$motivo}", ['reverso_id' => $reverso->identificador], userId: $userId);

            return $reverso;
        });
    }

    public function recalcularObligacion(ObligacionPago $obligacion): void
    {
        $pagos = (string) ($obligacion->transacciones()
            ->where('tipo', 'pago')
            ->where('estado', 'confirmado')
            ->sum('monto') ?: '0.00');

        $pagado = number_format((float) $pagos, 2, '.', '');
        $total = number_format((float) $obligacion->monto_total, 2, '.', '');
        $saldo = bcsub($total, $pagado, 2);
        if (bccomp($saldo, '0.00', 2) < 0) {
            $saldo = '0.00';
        }

        $estado = $obligacion->estado === 'anulada'
            ? 'anulada'
            : (bccomp($saldo, '0.00', 2) === 0 ? 'pagada' : (bccomp($pagado, '0.00', 2) > 0 ? 'parcial' : 'pendiente'));

        $obligacion->update([
            'monto_pagado' => $pagado,
            'saldo_pendiente' => $saldo,
            'estado' => $estado,
        ]);

        /** @var Matricula $matricula */
        $matricula = Matricula::query()->lockForUpdate()->findOrFail($obligacion->matricula_id);
        $nuevoEstadoMat = $matricula->estado === 'anulada'
            ? 'anulada'
            : ($estado === 'pagada' ? 'pagada' : 'pendiente');

        $matricula->update([
            'monto_pagado' => $pagado,
            'estado' => $nuevoEstadoMat,
        ]);
    }
}
