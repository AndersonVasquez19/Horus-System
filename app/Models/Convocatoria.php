<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $identificador
 * @property int $curso_id
 * @property string $codigo
 * @property string $nombre
 * @property string $modalidad
 * @property string|null $enlace_virtual_cifrado
 * @property Carbon $fecha_inicio
 * @property Carbon $fecha_fin
 * @property int $cupos_maximos
 * @property int $cupos_ocupados
 * @property string $estado
 * @property-read Curso $curso
 * @property-read Collection<int, ConvocatoriaHorario> $horarios
 * @property-read Collection<int, Matricula> $matriculas
 */
final class Convocatoria extends Model
{
    use SoftDeletes;

    protected $table = 'convocatorias';

    protected $fillable = [
        'identificador',
        'curso_id',
        'codigo',
        'nombre',
        'modalidad',
        'enlace_virtual_cifrado',
        'fecha_inicio',
        'fecha_fin',
        'cupos_maximos',
        'cupos_ocupados',
        'estado',
    ];

    protected $hidden = ['enlace_virtual_cifrado'];

    protected function casts(): array
    {
        return [
            'fecha_inicio' => 'date',
            'fecha_fin' => 'date',
            'cupos_maximos' => 'integer',
            'cupos_ocupados' => 'integer',
            'enlace_virtual_cifrado' => 'encrypted',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (Convocatoria $c): void {
            $c->identificador ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<Curso, $this> */
    public function curso(): BelongsTo
    {
        return $this->belongsTo(Curso::class);
    }

    /** @return HasMany<ConvocatoriaHorario, $this> */
    public function horarios(): HasMany
    {
        return $this->hasMany(ConvocatoriaHorario::class);
    }

    /** @return HasMany<Matricula, $this> */
    public function matriculas(): HasMany
    {
        return $this->hasMany(Matricula::class);
    }

    public function cuposDisponibles(): int
    {
        return max(0, $this->cupos_maximos - $this->cupos_ocupados);
    }
}
