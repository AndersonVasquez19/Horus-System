<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $identificador
 * @property int $matricula_id
 * @property string $concepto
 * @property string $moneda
 * @property string $monto_total
 * @property string $monto_pagado
 * @property string $saldo_pendiente
 * @property Carbon|null $fecha_vencimiento
 * @property string $estado
 * @property-read Matricula $matricula
 * @property-read Collection<int, CuotaObligacion> $cuotas
 * @property-read Collection<int, TransaccionPago> $transacciones
 */
final class ObligacionPago extends Model
{
    protected $table = 'obligaciones_pago';

    protected $fillable = [
        'identificador',
        'matricula_id',
        'concepto',
        'moneda',
        'monto_total',
        'monto_pagado',
        'saldo_pendiente',
        'fecha_vencimiento',
        'estado',
    ];

    protected function casts(): array
    {
        return [
            'monto_total' => 'decimal:2',
            'monto_pagado' => 'decimal:2',
            'saldo_pendiente' => 'decimal:2',
            'fecha_vencimiento' => 'date',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (ObligacionPago $o): void {
            $o->identificador ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<Matricula, $this> */
    public function matricula(): BelongsTo
    {
        return $this->belongsTo(Matricula::class);
    }

    /** @return HasMany<CuotaObligacion, $this> */
    public function cuotas(): HasMany
    {
        return $this->hasMany(CuotaObligacion::class, 'obligacion_id');
    }

    /** @return HasMany<TransaccionPago, $this> */
    public function transacciones(): HasMany
    {
        return $this->hasMany(TransaccionPago::class, 'obligacion_id');
    }
}
