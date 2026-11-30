<?php

declare(strict_types=1);

use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/*
 * La ficha de un curso PUBLICADO (lo que abre «Ver») debe responder y marcar igual que el listado si quedó desactualizada.
 */

function fcpCurso(string $titulo): Curso
{
    $curso = Curso::create(['codigo' => 'FCP-1', 'nombre' => 'Ciencias Sociales', 'descripcion' => 'x', 'categoria' => 'educacion', 'duracion_horas' => 180,
        'precio' => '300.00', 'modalidad' => 'presencial', 'horario' => '3 a 5 pm', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    CursoPublicacion::query()->create(['curso_id' => $curso->id, 'titulo' => $titulo, 'resumen' => 'Resumen público del curso.', 'modalidad' => 'presencial',
        'horario' => '3 a 5 pm', 'vigente_desde' => '2026-11-01', 'vigente_hasta' => '2027-01-31', 'publicada' => true, 'autorizado_at' => now()]);

    return $curso;
}

test('la ficha de un curso publicado responde y avisa si quedó desactualizada', function (): void {
    $this->travelTo(Carbon::parse('2026-11-30 15:00:00', 'UTC'));
    $curso = fcpCurso('Título anterior');

    $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/cursos/{$curso->id}")->assertOk()
        ->assertJsonPath('data.publicado', true)
        ->assertJsonPath('data.ficha_desactualizada', true);
});

test('una ficha publicada al día no se marca, y editar o duplicar ese curso sigue respondiendo', function (): void {
    $this->travelTo(Carbon::parse('2026-11-30 15:00:00', 'UTC'));
    $curso = fcpCurso('Ciencias Sociales');
    Convocatoria::forceCreate(['identificador' => (string) Str::uuid(), 'codigo' => 'CNV-FCP-1', 'curso_id' => $curso->id,
        'modalidad' => 'presencial', 'fecha_inicio' => '2026-12-14', 'fecha_fin' => '2027-01-08', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'abierta', 'revision' => 1]);
    $admin = $this->usuarioConRol('admin');

    $this->panelComo($admin, 'GET', "academico/cursos/{$curso->id}")->assertOk()->assertJsonPath('data.ficha_desactualizada', false);
    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", ['codigo' => 'FCP-1', 'nombre' => 'Ciencias Sociales', 'descripcion' => 'Descripción editada del curso',
        'categoria' => 'educacion', 'duracion_horas' => 180, 'precio' => '300.00', 'modalidad' => 'presencial', 'horario' => '3 a 5 pm', 'cupos_maximos' => 10, 'estado' => 'activo'])->assertOk();
    $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/duplicar")->assertSuccessful();
});
