<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $obligacion_id
 * @property int $numero
 * @property string $monto
 * @property string $monto_pagado
 * @property Carbon $fecha_vencimiento
 * @property string $estado
 */
final class CuotaObligacion extends Model
{
    protected $table = 'cuotas_obligacion';

    protected $fillable = ['obligacion_id', 'numero', 'monto', 'monto_pagado', 'fecha_vencimiento', 'estado'];

    protected function casts(): array
    {
        return [
            'numero' => 'integer',
            'monto' => 'decimal:2',
            'monto_pagado' => 'decimal:2',
            'fecha_vencimiento' => 'date',
        ];
    }

    /** @return BelongsTo<ObligacionPago, $this> */
    public function obligacion(): BelongsTo
    {
        return $this->belongsTo(ObligacionPago::class, 'obligacion_id');
    }
}
