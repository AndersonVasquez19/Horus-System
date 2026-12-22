<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $codigo
 * @property int $estudiante_id
 * @property int $curso_id
 * @property int $convocatoria_id
 * @property Carbon $fecha_matricula
 * @property string $monto_total
 * @property string $monto_pagado
 * @property string $estado
 * @property string|null $motivo_anulacion
 * @property Carbon|null $anulada_at
 * @property int|null $registrado_por
 * @property-read Estudiante $estudiante
 * @property-read Curso $curso
 * @property-read Convocatoria $convocatoria
 * @property-read ObligacionPago|null $obligacion
 * @property-read Collection<int, Certificado> $certificados
 */
final class Matricula extends Model
{
    use SoftDeletes;

    protected $table = 'matriculas';

    protected $fillable = [
        'codigo',
        'estudiante_id',
        'curso_id',
        'convocatoria_id',
        'fecha_matricula',
        'monto_total',
        'monto_pagado',
        'estado',
        'motivo_anulacion',
        'anulada_at',
        'registrado_por',
    ];

    protected function casts(): array
    {
        return [
            'fecha_matricula' => 'date',
            'monto_total' => 'decimal:2',
            'monto_pagado' => 'decimal:2',
            'anulada_at' => 'datetime',
        ];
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

    /** @return BelongsTo<Convocatoria, $this> */
    public function convocatoria(): BelongsTo
    {
        return $this->belongsTo(Convocatoria::class);
    }

    /** @return HasOne<ObligacionPago, $this> */
    public function obligacion(): HasOne
    {
        return $this->hasOne(ObligacionPago::class);
    }

    /** @return HasMany<Certificado, $this> */
    public function certificados(): HasMany
    {
        return $this->hasMany(Certificado::class);
    }

    /** @return BelongsTo<User, $this> */
    public function registradoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'registrado_por');
    }
}
