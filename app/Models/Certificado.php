<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property string $id
 * @property string $codigo
 * @property int $matricula_id
 * @property int $estudiante_id
 * @property int $curso_id
 * @property string $estudiante_nombre
 * @property string $estudiante_dni
 * @property string $curso_nombre
 * @property int $duracion_horas
 * @property Carbon $fecha_emision
 * @property string $estado
 * @property string|null $motivo_anulacion
 */
final class Certificado extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'certificados';

    protected $fillable = [
        'id',
        'codigo',
        'matricula_id',
        'estudiante_id',
        'curso_id',
        'estudiante_nombre',
        'estudiante_dni',
        'curso_nombre',
        'duracion_horas',
        'fecha_emision',
        'estado',
        'motivo_anulacion',
        'anulado_at',
        'correo_enviado_at',
        'correo_anulacion_at',
        'emitido_por',
        'anulado_por',
    ];

    protected function casts(): array
    {
        return [
            'duracion_horas' => 'integer',
            'fecha_emision' => 'date',
            'anulado_at' => 'datetime',
            'correo_enviado_at' => 'datetime',
            'correo_anulacion_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        self::creating(function (Certificado $c): void {
            $c->id ??= (string) Str::uuid();
        });
    }

    /** @return BelongsTo<Matricula, $this> */
    public function matricula(): BelongsTo
    {
        return $this->belongsTo(Matricula::class);
    }

    /** @return BelongsTo<Estudiante, $this> */
    public function estudiante(): BelongsTo
    {
        return $this->belongsTo(Estudiante::class);
    }

    /** @return BelongsTo<Curso, $this> */
    public function curso(): BelongsTo
    {
        return $this->belongsTo(Curso::class);
    }

    /** @return BelongsTo<User, $this> */
    public function emitidoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'emitido_por');
    }
}
