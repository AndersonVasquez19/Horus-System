<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $convocatoria_id
 * @property string $dia
 * @property string $hora_inicio
 * @property string $hora_fin
 */
final class ConvocatoriaHorario extends Model
{
    protected $table = 'convocatoria_horarios';

    protected $fillable = ['convocatoria_id', 'dia', 'hora_inicio', 'hora_fin'];

    /** @return BelongsTo<Convocatoria, $this> */
    public function convocatoria(): BelongsTo
    {
        return $this->belongsTo(Convocatoria::class);
    }
}
