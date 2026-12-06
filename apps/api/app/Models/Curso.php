<?php

namespace App\Models;

use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Curso extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'codigo',
        'nombre',
        'descripcion',
        'categoria',
        'duracion_horas',
        'precio',
        'modalidad',
        'horario',
        'enlace_grupo_whatsapp',
        'cupos_maximos',
        'cupos_disponibles',
        'estado',
    ];

    protected function casts(): array
    {
        return [
            'duracion_horas' => 'integer',
            'precio' => 'decimal:2',
            'cupos_maximos' => 'integer',
            'cupos_disponibles' => 'integer',
        ];
    }

    /** @return HasMany<Matricula, $this> */
    /**
     * El enlace de invitación al grupo de WhatsApp es un dato privado: solo lo ve quien lo usa o lo mantiene (matricular o editar el curso).
     */
    public static function enlaceGrupoVisible(?string $enlace): ?string
    {
        $actor = request()->user();

        return $enlace !== null && $actor !== null && ($actor->can('matriculas.crear') || $actor->can('cursos.editar')) ? $enlace : null;
    }

    /** @return HasMany<Matricula, $this> */
    public function matriculas(): HasMany
    {
        return $this->hasMany(Matricula::class);
    }

    /** @return HasMany<Convocatoria, $this> */
    public function convocatorias(): HasMany
    {
        return $this->hasMany(Convocatoria::class);
    }

    /**
     * Convocatorias que admiten una matrícula nueva: abiertas o en curso y con cupo libre. Es la única fuente de cupos
     * de un curso (05/12/2026); el contador propio del curso solo lo usan las matrículas antiguas sin convocatoria.
     *
     * @return Closure(Builder<Convocatoria>): void
     */
    public static function filtroConvocatoriaMatriculable(): Closure
    {
        return static function (Builder $convocatorias): void {
            $convocatorias->whereIn('estado', Convocatoria::MATRICULABLES)->where('cupos_disponibles', '>', 0);
        };
    }

    /**
     * Cursos con al menos una convocatoria matriculable.
     *
     * @param  Builder<Curso>  $query
     */
    public function scopeConConvocatoriaMatriculable(Builder $query): void
    {
        $query->whereHas('convocatorias', self::filtroConvocatoriaMatriculable());
    }

    /**
     * Añade `convocatorias_abiertas` (cantidad) y `cupos_libres` (suma de cupos disponibles) de las convocatorias
     * matriculables, sin consultas por fila.
     *
     * @param  Builder<Curso>  $query
     */
    public function scopeConOfertaDeConvocatorias(Builder $query): void
    {
        $query->withCount(['convocatorias as convocatorias_abiertas' => self::filtroConvocatoriaMatriculable()])
            ->withSum(['convocatorias as cupos_libres' => self::filtroConvocatoriaMatriculable()], 'cupos_disponibles');
    }

    /** Igual que {@see scopeConOfertaDeConvocatorias()} para un curso ya cargado (ficha, restauración). */
    public function cargarOfertaDeConvocatorias(): static
    {
        $this->loadCount(['convocatorias as convocatorias_abiertas' => self::filtroConvocatoriaMatriculable()])
            ->loadSum(['convocatorias as cupos_libres' => self::filtroConvocatoriaMatriculable()], 'cupos_disponibles');

        return $this;
    }

    /** @return HasOne<CursoPublicacion, $this> */
    public function publicacion(): HasOne
    {
        return $this->hasOne(CursoPublicacion::class);
    }

    /** @return BelongsToMany<Estudiante, $this> */
    public function estudiantes(): BelongsToMany
    {
        return $this->belongsToMany(Estudiante::class, 'matriculas')
            ->withPivot(['id', 'fecha_matricula', 'estado', 'monto_pagado', 'observaciones', 'deleted_at'])
            ->withTimestamps()
            ->wherePivotNull('deleted_at')
            ->wherePivot('estado', '!=', 'anulada');
    }
}
