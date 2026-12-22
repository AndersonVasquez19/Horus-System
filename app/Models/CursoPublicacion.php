<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $curso_id
 * @property bool $publicado
 * @property string $titulo_publico
 * @property string $resumen
 * @property string|null $descripcion_publica
 * @property string $modalidad_publica
 * @property string|null $duracion_texto
 * @property string|null $inicio_texto
 * @property string|null $horario_texto
 * @property string|null $certificacion_texto
 * @property string|null $temario
 * @property string|null $imagen_ruta
 * @property Carbon|null $vigente_desde
 * @property Carbon|null $vigente_hasta
 * @property int|null $publicado_por
 * @property Carbon|null $publicado_at
 * @property-read Curso $curso
 */
final class CursoPublicacion extends Model
{
    protected $table = 'curso_publicaciones';

    protected $fillable = [
        'curso_id',
        'publicado',
        'titulo_publico',
        'resumen',
        'descripcion_publica',
        'modalidad_publica',
        'duracion_texto',
        'inicio_texto',
        'horario_texto',
        'certificacion_texto',
        'temario',
        'imagen_ruta',
        'vigente_desde',
        'vigente_hasta',
        'publicado_por',
        'publicado_at',
    ];

    protected function casts(): array
    {
        return [
            'publicado' => 'boolean',
            'vigente_desde' => 'date',
            'vigente_hasta' => 'date',
            'publicado_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Curso, $this> */
    public function curso(): BelongsTo
    {
        return $this->belongsTo(Curso::class);
    }

    /** @return BelongsTo<User, $this> */
    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'publicado_por');
    }
}
