<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\ConvocatoriaHorario;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/*
 * Fase 3b de la auditoría (30/11/2026): la ficha pública PROPONE valores tomados del curso y de su próxima edición y avisa
 * de desajustes, sin escribir ni publicar nada por su cuenta.
 */

beforeEach(function (): void {
    $this->travelTo(Carbon::parse('2026-11-30 15:00:00', 'UTC'));
});

function sfCurso(array $atributos = []): Curso
{
    return Curso::create([
        'codigo' => 'SF-'.Str::random(4), 'nombre' => 'Excel para oficina', 'descripcion' => 'Aprende fórmulas, tablas dinámicas y gráficos para el trabajo diario. Incluye casos prácticos.',
        'categoria' => 'tecnologia', 'duracion_horas' => 24, 'precio' => '250.00', 'modalidad' => 'semipresencial', 'horario' => 'Sábados por la mañana',
        'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo', ...$atributos,
    ]);
}

function sfEdicion(Curso $curso, string $inicio, string $fin, string $estado = 'abierta', string $modalidad = 'virtual'): Convocatoria
{
    return Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-SF-'.Str::random(4), 'curso_id' => $curso->id, 'modalidad' => $modalidad,
        'fecha_inicio' => $inicio, 'fecha_fin' => $fin, 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => $estado, 'revision' => 1,
    ]);
}

function sfHorario(Convocatoria $c, int $dia, string $inicio, string $fin): void
{
    $h = new ConvocatoriaHorario(['dia_semana' => $dia, 'hora_inicio' => $inicio, 'hora_fin' => $fin]);
    $h->convocatoria_id = $c->id;
    $h->save();
}

test('propone título, resumen, modalidad, horario, fechas y duración desde la próxima edición, sin precio ni cupos', function (): void {
    $curso = sfCurso();
    $edicion = sfEdicion($curso, '2026-12-14', '2027-01-08');
    sfHorario($edicion, 1, '18:00', '20:00');
    sfHorario($edicion, 3, '18:00', '20:00');
    sfEdicion($curso, '2027-02-01', '2027-02-28'); // posterior: no es la próxima

    $datos = $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}/publicacion")->assertOk()->json('data');
    $s = $datos['sugerencias'];

    expect($s['titulo'])->toBe('Excel para oficina')
        ->and($s['resumen'])->toStartWith('Aprende fórmulas')
        ->and($s['modalidad'])->toBe('virtual')
        ->and($s['horario'])->toBe('Lun y Mié 18:00–20:00')
        ->and($s['fecha_inicio'])->toBe('2026-12-14')
        ->and($s['duracion'])->toBe('24 horas · 4 semanas')
        ->and($s['vigente_desde'])->toBe('2026-11-30')
        ->and($s['vigente_hasta'])->toBe('2026-12-14')
        ->and($s['edicion']['codigo'])->toBe($edicion->codigo)
        ->and(json_encode($s))->not->toContain('250')
        ->and($datos['ficha'])->toBeNull()
        ->and($datos['diferencias'])->toBe([]);
    // Consultar no crea ni publica la ficha.
    expect(CursoPublicacion::query()->count())->toBe(0)->and(AuditLog::query()->where('action', 'curso_publicado')->count())->toBe(0);
});

test('sin edición propone los datos del curso (incluida la modalidad semipresencial) y 30 días de vigencia', function (): void {
    $curso = sfCurso(['descripcion' => 'Llámanos al 987654321 para más información del curso.']);

    $s = $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}/publicacion")->json('data.sugerencias');

    expect($s['modalidad'])->toBe('semipresencial')
        ->and($s['horario'])->toBe('Sábados por la mañana')
        ->and($s['fecha_inicio'])->toBeNull()
        ->and($s['duracion'])->toBe('24 horas')
        ->and($s['resumen'])->toBeNull() // trae un teléfono: no se propone
        ->and($s['vigente_hasta'])->toBe('2026-12-30')
        ->and($s['edicion'])->toBeNull();
});

test('avisa de las diferencias de una ficha publicada y el listado la marca como desactualizada', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = sfCurso(['nombre' => 'Excel avanzado']);
    $al_dia = sfCurso(['nombre' => 'Word básico']);
    sfEdicion($al_dia, '2026-12-14', '2027-01-08', 'abierta', 'semipresencial');
    foreach ([[$curso, 'Excel para oficina', '30 horas', '2026-12-20'], [$al_dia, 'Word básico', '24 horas', null]] as [$c, $titulo, $duracion, $inicio]) {
        CursoPublicacion::query()->create([
            'curso_id' => $c->id, 'titulo' => $titulo, 'resumen' => 'Resumen público del curso.', 'modalidad' => 'semipresencial',
            'horario' => 'Sábados por la mañana', 'duracion' => $duracion, 'fecha_inicio' => $inicio,
            'vigente_desde' => '2026-11-01', 'vigente_hasta' => '2027-01-31', 'publicada' => true, 'autorizado_por' => $admin->id, 'autorizado_at' => now(),
        ]);
    }

    $diferencias = $this->panelComo($admin, 'GET', "academico/cursos/{$curso->id}/publicacion")->json('data.diferencias');
    expect(array_column($diferencias, 'campo'))->toEqualCanonicalizing(['titulo', 'duracion', 'fecha_inicio', 'vigencia']);

    $this->panelComo($admin, 'GET', 'academico/cursos?ficha_desactualizada=1')->assertOk()
        ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $curso->id)->assertJsonPath('data.0.ficha_desactualizada', true);
    $this->panelComo($admin, 'GET', 'academico/cursos?busqueda=Word')->assertJsonPath('data.0.ficha_desactualizada', false);
});
