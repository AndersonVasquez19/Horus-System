<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $reclamacion_id
 * @property int|null $user_id
 * @property string $accion
 * @property string|null $nota
 * @property Carbon $created_at
 */
final class ReclamacionHistorial extends Model
{
    public $timestamps = false;

    protected $table = 'reclamacion_historial';

    protected $fillable = ['reclamacion_id', 'user_id', 'accion', 'nota', 'created_at'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    /** @return BelongsTo<Reclamacion, $this> */
    public function reclamacion(): BelongsTo
    {
        return $this->belongsTo(Reclamacion::class, 'reclamacion_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
