<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $identificador
 * @property string $nombre
 * @property string $email
 * @property string|null $telefono
 * @property string $asunto
 * @property string $mensaje
 * @property string $estado
 * @property int|null $atendido_por
 * @property Carbon|null $atendido_at
 * @property string|null $nota_atencion
 */
final class MensajeContacto extends Model
{
    protected $table = 'mensajes_contacto';

    protected $fillable = [
        'identificador',
        'nombre',
        'email',
        'telefono',
        'asunto',
        'mensaje',
        'estado',
        'atendido_por',
        'atendido_at',
        'nota_atencion',
    ];

    protected function casts(): array
    {
        return ['atendido_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        self::creating(function (MensajeContacto $m): void {
            $m->identificador ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<User, $this> */
    public function atendidoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'atendido_por');
    }
}
