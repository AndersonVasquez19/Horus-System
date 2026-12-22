<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * @property int $id
 * @property string $codigo
 * @property string $nombre
 * @property string $slug
 * @property string $descripcion
 * @property string $modalidad
 * @property int $duracion_horas
 * @property string $precio
 * @property string|null $grupo_whatsapp_url
 * @property string $estado
 * @property-read CursoPublicacion|null $publicacion
 * @property-read Collection<int, Convocatoria> $convocatorias
 * @property-read Collection<int, Matricula> $matriculas
 */
final class Curso extends Model
{
    use SoftDeletes;

    protected $table = 'cursos';

    protected $fillable = [
        'codigo',
        'nombre',
        'slug',
        'descripcion',
        'modalidad',
        'duracion_horas',
        'precio',
        'grupo_whatsapp_url',
        'estado',
    ];

    protected function casts(): array
    {
        return [
            'duracion_horas' => 'integer',
            'precio' => 'decimal:2',
        ];
    }

    /** @return HasOne<CursoPublicacion, $this> */
    public function publicacion(): HasOne
    {
        return $this->hasOne(CursoPublicacion::class);
    }

    /** @return HasMany<Convocatoria, $this> */
    public function convocatorias(): HasMany
    {
        return $this->hasMany(Convocatoria::class);
    }

    /** @return HasMany<Matricula, $this> */
    public function matriculas(): HasMany
    {
        return $this->hasMany(Matricula::class);
    }
}
