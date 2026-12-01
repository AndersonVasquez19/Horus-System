<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/*
 * El formulario de la ficha pública se rellena con los datos del CURSO (nombre, descripción, modalidad, duración y
 * horario). Consultar no escribe ni publica nada.
 */

beforeEach(function (): void {
    $this->travelTo(Carbon::parse('2026-11-30 15:00:00', 'UTC'));
});

/** @param array<string, mixed> $atributos */
function sfCurso(array $atributos = []): Curso
{
    return Curso::create([
        'codigo' => 'SF-'.Str::random(4), 'nombre' => 'Excel para oficina', 'descripcion' => 'Aprende fórmulas, tablas dinámicas y gráficos para el trabajo diario. Incluye casos prácticos.',
        'categoria' => 'tecnologia', 'duracion_horas' => 24, 'precio' => '250.00', 'modalidad' => 'semipresencial', 'horario' => 'Sábados por la mañana',
        'cupos_maximos' => 10, 'cupos_disponibles' => 7, 'estado' => 'activo', ...$atributos,
    ]);
}

test('propone los datos del curso aunque su próxima edición sea distinta, sin precio, cupos ni código', function (): void {
    $curso = sfCurso(['codigo' => 'SF-CODIGO']);
    Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-SF-1', 'curso_id' => $curso->id, 'modalidad' => 'virtual',
        'fecha_inicio' => '2026-12-14', 'fecha_fin' => '2027-01-08', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'abierta', 'revision' => 1,
    ]);

    $datos = $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}/publicacion")->assertOk()->json('data');

    expect($datos['sugerencias'])->toBe([
        'titulo' => 'Excel para oficina',
        'resumen' => $curso->descripcion,
        'resumen_aviso' => null,
        'modalidad' => 'semipresencial',
        'horario' => 'Sábados por la mañana',
        'duracion' => '24 horas',
        'vigente_desde' => '2026-11-30',
        'vigente_hasta' => '2026-12-30',
    ])->and($datos['ficha'])->toBeNull()->and($datos)->not->toHaveKey('diferencias');
    // Consultar no crea ni publica la ficha.
    expect(CursoPublicacion::query()->count())->toBe(0)->and(AuditLog::query()->where('action', 'curso_publicado')->count())->toBe(0);
});

test('una descripción con datos que la web no admite no se copia y se explica', function (): void {
    $curso = sfCurso(['descripcion' => 'Llámanos al 987654321 para más información del curso.']);

    $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}/publicacion")->assertOk()
        ->assertJsonPath('data.sugerencias.resumen', null)
        ->assertJsonPath('data.sugerencias.resumen_aviso', 'privado');
});

test('una descripción larga se recorta a 500 caracteres en un punto y se explica', function (): void {
    $curso = sfCurso(['descripcion' => str_repeat('Contenido práctico del curso. ', 40)]);

    $s = $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}/publicacion")->json('data.sugerencias');

    expect($s['resumen_aviso'])->toBe('recortado')
        ->and(mb_strlen($s['resumen']))->toBeLessThanOrEqual(500)
        ->and($s['resumen'])->toEndWith('.');
});

test('los errores de la ficha llaman «descripción» al campo, como en el curso', function (): void {
    $curso = sfCurso();

    $respuesta = $this->panelComo($this->usuarioConRol('admin'), 'PUT', "academico/cursos/{$curso->id}/publicacion", ['titulo' => 'Excel para oficina', 'resumen' => ''])
        ->assertUnprocessable();

    expect($respuesta->json('errors.resumen.0'))->toContain('descripción')->not->toContain('resumen');
});
