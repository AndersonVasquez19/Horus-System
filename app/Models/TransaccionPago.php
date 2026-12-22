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
 * @property int $obligacion_id
 * @property int $metodo_pago_id
 * @property string $tipo
 * @property int|null $reversa_de_id
 * @property string $monto
 * @property string|null $referencia
 * @property Carbon $fecha_pago
 * @property string $estado
 * @property string|null $observacion
 * @property string|null $motivo_rechazo
 * @property int|null $registrado_por
 * @property int|null $resuelto_por
 * @property Carbon|null $resuelto_at
 * @property-read ObligacionPago $obligacion
 * @property-read MetodoPago $metodo
 * @property-read Collection<int, ComprobantePago> $comprobantes
 */
final class TransaccionPago extends Model
{
    protected $table = 'transacciones_pago';

    protected $fillable = [
        'identificador',
        'obligacion_id',
        'metodo_pago_id',
        'tipo',
        'reversa_de_id',
        'monto',
        'referencia',
        'fecha_pago',
        'estado',
        'observacion',
        'motivo_rechazo',
        'registrado_por',
        'resuelto_por',
        'resuelto_at',
    ];

    protected function casts(): array
    {
        return [
            'monto' => 'decimal:2',
            'fecha_pago' => 'date',
            'resuelto_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (TransaccionPago $t): void {
            $t->identificador ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<ObligacionPago, $this> */
    public function obligacion(): BelongsTo
    {
        return $this->belongsTo(ObligacionPago::class, 'obligacion_id');
    }

    /** @return BelongsTo<MetodoPago, $this> */
    public function metodo(): BelongsTo
    {
        return $this->belongsTo(MetodoPago::class, 'metodo_pago_id');
    }

    /** @return HasMany<ComprobantePago, $this> */
    public function comprobantes(): HasMany
    {
        return $this->hasMany(ComprobantePago::class, 'transaccion_id');
    }

    /** @return BelongsTo<User, $this> */
    public function registradoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'registrado_por');
    }

    /** @return BelongsTo<User, $this> */
    public function resueltoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resuelto_por');
    }
}
