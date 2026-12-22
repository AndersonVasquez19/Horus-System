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
 * @property string $codigo
 * @property string $tipo
 * @property string $consumidor_nombre
 * @property string $consumidor_documento_tipo
 * @property string $consumidor_documento
 * @property string $consumidor_email
 * @property string|null $consumidor_telefono
 * @property string|null $consumidor_direccion
 * @property bool $es_menor
 * @property string|null $apoderado_nombre
 * @property string $bien_tipo
 * @property string|null $monto_reclamado
 * @property string $bien_descripcion
 * @property string $detalle
 * @property string $pedido
 * @property string $estado
 * @property string|null $respuesta
 * @property int|null $asignado_a
 * @property Carbon $fecha_limite
 * @property Carbon|null $respondida_at
 * @property-read Collection<int, ReclamacionHistorial> $historial
 */
final class Reclamacion extends Model
{
    protected $table = 'reclamaciones';

    protected $fillable = [
        'identificador',
        'codigo',
        'tipo',
        'consumidor_nombre',
        'consumidor_documento_tipo',
        'consumidor_documento',
        'consumidor_email',
        'consumidor_telefono',
        'consumidor_direccion',
        'es_menor',
        'apoderado_nombre',
        'bien_tipo',
        'monto_reclamado',
        'bien_descripcion',
        'detalle',
        'pedido',
        'estado',
        'respuesta',
        'asignado_a',
        'fecha_limite',
        'respondida_at',
        'ip_hash',
    ];

    protected function casts(): array
    {
        return [
            'es_menor' => 'boolean',
            'monto_reclamado' => 'decimal:2',
            'fecha_limite' => 'date',
            'respondida_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (Reclamacion $r): void {
            $r->identificador ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<User, $this> */
    public function asignadoA(): BelongsTo
    {
        return $this->belongsTo(User::class, 'asignado_a');
    }

    /** @return HasMany<ReclamacionHistorial, $this> */
    public function historial(): HasMany
    {
        return $this->hasMany(ReclamacionHistorial::class, 'reclamacion_id')->latest('created_at');
    }
}
