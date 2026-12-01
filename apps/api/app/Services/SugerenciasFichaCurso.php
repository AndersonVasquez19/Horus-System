<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Curso;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Carbon\CarbonImmutable;

/**
 * Datos con los que se rellena el formulario de la ficha pública: salen SOLO del curso (nombre, descripción, modalidad,
 * duración y horario), más la vigencia por defecto. Nunca precio, cupos, código ni enlaces privados.
 *
 * Solo LEE y PROPONE: la ficha se guarda cuando la persona con `cursos.publicar` la revisa y la autoriza
 * (CLAUDE.md §4, publicación editorial).
 *
 * @phpstan-type Sugerencias array{titulo: string, resumen: string|null, resumen_aviso: 'privado'|'recortado'|null, modalidad: string, horario: string|null, duracion: string|null, vigente_desde: string, vigente_hasta: string}
 */
final class SugerenciasFichaCurso
{
    private const MAX_RESUMEN = 500;

    /** @return Sugerencias */
    public function sugerencias(Curso $curso): array
    {
        $hoy = HoraLocal::hoy();
        $horario = trim((string) $curso->horario);
        $vigenciaDias = Entrada::entero(config('academico.ficha_sugerencias.vigencia_dias', 30), 30);
        [$resumen, $aviso] = $this->resumen($curso->descripcion);

        return [
            'titulo' => mb_substr($curso->nombre, 0, 120),
            'resumen' => $resumen,
            'resumen_aviso' => $aviso,
            'modalidad' => $curso->modalidad,
            'horario' => $horario === '' ? null : mb_substr($horario, 0, 200),
            'duracion' => $curso->duracion_horas > 0 ? "{$curso->duracion_horas} horas" : null,
            'vigente_desde' => $hoy,
            'vigente_hasta' => CarbonImmutable::parse($hoy)->addDays($vigenciaDias)->toDateString(),
        ];
    }

    /**
     * Descripción del curso apta para la web: si tiene datos que la ficha pública no admite, no se copia; si es larga, se
     * recorta en el último punto. El segundo valor explica a la persona qué pasó.
     *
     * @return array{0: string|null, 1: 'privado'|'recortado'|null}
     */
    private function resumen(?string $descripcion): array
    {
        $texto = trim(preg_replace('/\s+/u', ' ', (string) $descripcion) ?? '');
        if (mb_strlen($texto) < 10) {
            return [null, null];
        }
        if (preg_match(ExportadorCatalogoAdvisor::PRIVACIDAD, $texto) === 1) {
            return [null, 'privado'];
        }
        if (mb_strlen($texto) <= self::MAX_RESUMEN) {
            return [$texto, null];
        }
        $corte = mb_substr($texto, 0, self::MAX_RESUMEN);
        $punto = mb_strrpos($corte, '.');
        $recortado = $punto !== false && $punto >= 100 ? mb_substr($corte, 0, $punto + 1) : rtrim(mb_substr($corte, 0, self::MAX_RESUMEN - 3)).'…';

        return [$recortado, 'recortado'];
    }
}
