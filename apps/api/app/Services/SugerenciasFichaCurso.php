<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Convocatoria;
use App\Models\ConvocatoriaHorario;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Carbon\CarbonImmutable;

/**
 * Coherencia entre un curso, su próxima edición y su ficha pública (auditoría de las secciones académicas, 30/11/2026).
 *
 * Solo LEE y PROPONE: calcula los valores sugeridos para autorizar una ficha y las diferencias de una ficha ya publicada
 * frente al curso. Nunca escribe ni publica nada (la ficha solo se guarda cuando la persona con `cursos.publicar` la revisa
 * y la autoriza; CLAUDE.md §4, publicación editorial). No propone precio, cupos ni enlaces privados.
 *
 * @phpstan-type Sugerencias array{titulo: string, resumen: string|null, modalidad: string, horario: string|null, fecha_inicio: string|null, duracion: string|null, certificacion: string, inscripcion: string, vigente_desde: string, vigente_hasta: string, edicion: array{codigo: string, fecha_inicio: string, fecha_fin: string}|null}
 * @phpstan-type Diferencia array{campo: string, etiqueta: string, ficha: string|null, sugerido: string|null, mensaje: string}
 */
final class SugerenciasFichaCurso
{
    private const DIAS = [1 => 'Lun', 2 => 'Mar', 3 => 'Mié', 4 => 'Jue', 5 => 'Vie', 6 => 'Sáb', 7 => 'Dom'];

    /** Próxima edición que admite matrículas y aún no terminó (la de inicio más cercano). */
    public function proximaEdicion(Curso $curso): ?Convocatoria
    {
        return Convocatoria::query()
            ->where('curso_id', $curso->id)
            ->whereIn('estado', Convocatoria::MATRICULABLES)
            ->whereDate('fecha_fin', '>=', HoraLocal::hoy())
            ->orderBy('fecha_inicio')
            ->orderBy('id')
            ->first();
    }

    /** @return Sugerencias */
    public function sugerencias(Curso $curso): array
    {
        $hoy = HoraLocal::hoy();
        $edicion = $this->proximaEdicion($curso);
        $inicioFuturo = $edicion !== null && $edicion->fecha_inicio->toDateString() > $hoy ? $edicion->fecha_inicio->toDateString() : null;
        $vigenciaDias = Entrada::entero(config('academico.ficha_sugerencias.vigencia_dias', 30), 30);

        return [
            'titulo' => mb_substr($curso->nombre, 0, 120),
            'resumen' => $this->resumen($curso->descripcion),
            // La modalidad de la edición manda; si no hay, la del curso (también semipresencial, autorizada en el catálogo).
            'modalidad' => $edicion !== null ? $edicion->modalidad : $curso->modalidad,
            'horario' => $this->horario($edicion) ?? (trim((string) $curso->horario) !== '' ? mb_substr(trim((string) $curso->horario), 0, 200) : null),
            'fecha_inicio' => $inicioFuturo,
            'duracion' => $this->duracion($curso, $edicion),
            'certificacion' => Entrada::texto(config('academico.ficha_sugerencias.certificacion')),
            'inscripcion' => Entrada::texto(config('academico.ficha_sugerencias.inscripcion')),
            'vigente_desde' => $hoy,
            // Las inscripciones cierran al empezar la edición; sin edición futura, la vigencia por defecto.
            'vigente_hasta' => $inicioFuturo ?? CarbonImmutable::parse($hoy)->addDays($vigenciaDias)->toDateString(),
            'edicion' => $edicion === null ? null : [
                'codigo' => $edicion->codigo,
                'fecha_inicio' => $edicion->fecha_inicio->toDateString(),
                'fecha_fin' => $edicion->fecha_fin->toDateString(),
            ],
        ];
    }

    /**
     * Campos en los que una ficha publicada ya no coincide con el curso o con su próxima edición.
     *
     * @return list<Diferencia>
     */
    public function diferencias(Curso $curso, ?CursoPublicacion $ficha): array
    {
        if ($ficha === null || ! $ficha->publicada) {
            return [];
        }

        $sugerido = $this->sugerencias($curso);
        $hoy = HoraLocal::hoy();
        $diferencias = [];

        if ($this->normalizar($ficha->titulo) !== $this->normalizar($curso->nombre)) {
            $diferencias[] = $this->diferencia('titulo', 'Título', $ficha->titulo, $sugerido['titulo'], 'El nombre del curso cambió.');
        }
        if ($ficha->modalidad !== $sugerido['modalidad']) {
            $diferencias[] = $this->diferencia('modalidad', 'Modalidad', $ficha->modalidad, $sugerido['modalidad'], 'La modalidad no coincide con la del curso o su próxima edición.');
        }
        if ($sugerido['horario'] !== null && $this->normalizar($ficha->horario) !== $this->normalizar($sugerido['horario'])) {
            $diferencias[] = $this->diferencia('horario', 'Horario', $ficha->horario, $sugerido['horario'], 'El horario no coincide con el del curso o su próxima edición.');
        }
        if ($ficha->duracion !== null && ! str_contains($this->normalizar($ficha->duracion), (string) $curso->duracion_horas)) {
            $diferencias[] = $this->diferencia('duracion', 'Duración', $ficha->duracion, $sugerido['duracion'], "El curso dura {$curso->duracion_horas} horas.");
        }
        $inicioFicha = $ficha->fecha_inicio?->toDateString();
        if ($inicioFicha !== null && $inicioFicha >= $hoy && ! $this->hayEdicionQueEmpieza($curso, $inicioFicha)) {
            $diferencias[] = $this->diferencia('fecha_inicio', 'Fecha de inicio', $inicioFicha, $sugerido['fecha_inicio'], 'Ninguna edición abierta empieza en esa fecha.');
        }
        if ($sugerido['edicion'] === null && $ficha->vigente_hasta->toDateString() >= $hoy) {
            $diferencias[] = $this->diferencia('vigencia', 'Vigencia', $ficha->vigente_hasta->toDateString(), null, 'La ficha sigue visible, pero el curso no tiene ediciones abiertas.');
        }

        return $diferencias;
    }

    private function hayEdicionQueEmpieza(Curso $curso, string $fecha): bool
    {
        return Convocatoria::query()->where('curso_id', $curso->id)->whereIn('estado', Convocatoria::MATRICULABLES)->whereDate('fecha_inicio', $fecha)->exists();
    }

    /** Descripción recortada a 500 caracteres en el último punto; si contiene datos privados no se propone. */
    private function resumen(?string $descripcion): ?string
    {
        $texto = trim(preg_replace('/\s+/u', ' ', (string) $descripcion) ?? '');
        if (mb_strlen($texto) < 10 || preg_match(ExportadorCatalogoAdvisor::PRIVACIDAD, $texto) === 1) {
            return null;
        }
        if (mb_strlen($texto) <= 500) {
            return $texto;
        }
        $corte = mb_substr($texto, 0, 500);
        $punto = mb_strrpos($corte, '.');

        return $punto !== false && $punto >= 100 ? mb_substr($corte, 0, $punto + 1) : rtrim(mb_substr($corte, 0, 497)).'…';
    }

    /** Horario de la edición resumido: bloques con la misma hora se agrupan («Lun y Mié 18:00–20:00»). */
    private function horario(?Convocatoria $edicion): ?string
    {
        if ($edicion === null) {
            return null;
        }
        /** @var array<string, list<string>> $grupos */
        $grupos = [];
        foreach ($edicion->horarios()->orderBy('dia_semana')->orderBy('hora_inicio')->get() as $bloque) {
            /** @var ConvocatoriaHorario $bloque */
            $rango = substr((string) $bloque->hora_inicio, 0, 5).'–'.substr((string) $bloque->hora_fin, 0, 5);
            $grupos[$rango][] = self::DIAS[(int) $bloque->dia_semana] ?? (string) $bloque->dia_semana;
        }
        if ($grupos === []) {
            return null;
        }
        $partes = [];
        foreach ($grupos as $rango => $dias) {
            $ultimo = array_pop($dias);
            $partes[] = ($dias === [] ? $ultimo : implode(', ', $dias).' y '.$ultimo).' '.$rango;
        }

        return mb_substr(implode(' · ', $partes), 0, 200);
    }

    private function duracion(Curso $curso, ?Convocatoria $edicion): ?string
    {
        if ($curso->duracion_horas <= 0) {
            return null;
        }
        $texto = "{$curso->duracion_horas} horas";
        if ($edicion !== null) {
            $semanas = (int) ceil(($edicion->fecha_inicio->diffInDays($edicion->fecha_fin) + 1) / 7);
            if ($semanas > 0) {
                $texto .= ' · '.$semanas.($semanas === 1 ? ' semana' : ' semanas');
            }
        }

        return $texto;
    }

    private function normalizar(?string $texto): string
    {
        return mb_strtolower(trim(preg_replace('/\s+/u', ' ', (string) $texto) ?? ''));
    }

    /** @return Diferencia */
    private function diferencia(string $campo, string $etiqueta, ?string $ficha, ?string $sugerido, string $mensaje): array
    {
        return ['campo' => $campo, 'etiqueta' => $etiqueta, 'ficha' => $ficha, 'sugerido' => $sugerido, 'mensaje' => $mensaje];
    }
}
