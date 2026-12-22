<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $tipo
 * @property string $titulo
 * @property string $mensaje
 * @property string|null $enlace
 * @property string $audiencia
 * @property int|null $user_id
 * @property string|null $clave_unica
 * @property Carbon|null $created_at
 */
final class NotificacionInterna extends Model
{
    protected $table = 'notificaciones_internas';

    protected $fillable = ['tipo', 'titulo', 'mensaje', 'enlace', 'audiencia', 'user_id', 'clave_unica'];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsToMany<User, $this> */
    public function lectores(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'notificacion_lecturas', 'notificacion_id', 'user_id')
            ->withPivot('leida_at');
    }
}
