<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $identificador
 * @property string $canal
 * @property string $tipo
 * @property string $destinatario
 * @property string|null $proveedor_id
 * @property string $estado
 * @property int $intentos
 * @property string|null $motivo_estado
 * @property string|null $payload_cifrado
 * @property string|null $idempotency_key
 * @property Carbon|null $enviado_at
 * @property Carbon|null $ultimo_evento_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class AvisoExterno extends Model
{
    protected $table = 'avisos_externos';

    protected $fillable = [
        'identificador',
        'canal',
        'tipo',
        'destinatario',
        'proveedor_id',
        'estado',
        'intentos',
        'motivo_estado',
        'payload_cifrado',
        'idempotency_key',
        'enviado_at',
        'ultimo_evento_at',
    ];

    protected $hidden = ['payload_cifrado'];

    protected function casts(): array
    {
        return [
            'intentos' => 'integer',
            'enviado_at' => 'datetime',
            'ultimo_evento_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (AvisoExterno $a): void {
            $a->identificador ??= (string) Str::uuid();
        });
    }
}
