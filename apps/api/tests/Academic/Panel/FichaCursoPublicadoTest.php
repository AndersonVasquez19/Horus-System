<?php

declare(strict_types=1);

use App\Models\Curso;
use App\Models\CursoPublicacion;

/*
 * La ficha de un curso PUBLICADO (lo que abre «Ver») debe responder, igual que editarlo o duplicarlo.
 */

test('un curso publicado se abre, se edita y se duplica', function (): void {
    $curso = Curso::create(['codigo' => 'FCP-1', 'nombre' => 'Ciencias Sociales', 'descripcion' => 'x', 'categoria' => 'educacion', 'duracion_horas' => 180,
        'precio' => '300.00', 'modalidad' => 'presencial', 'horario' => '3 a 5 pm', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    CursoPublicacion::query()->create(['curso_id' => $curso->id, 'titulo' => 'Título anterior', 'resumen' => 'Resumen público del curso.', 'modalidad' => 'semipresencial',
        'horario' => '1 a 6 pm', 'vigente_desde' => '2026-11-01', 'vigente_hasta' => '2027-01-31', 'publicada' => true, 'autorizado_at' => now()]);
    $admin = $this->usuarioConRol('admin');

    $this->panelComo($admin, 'GET', "academico/cursos/{$curso->id}")->assertOk()->assertJsonPath('data.publicado', true);
    $this->panelComo($admin, 'GET', 'academico/cursos')->assertOk()->assertJsonPath('data.0.publicado', true);
    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", ['codigo' => 'FCP-1', 'nombre' => 'Ciencias Sociales', 'descripcion' => 'Descripción editada del curso',
        'categoria' => 'educacion', 'duracion_horas' => 180, 'precio' => '300.00', 'modalidad' => 'presencial', 'horario' => '3 a 5 pm', 'cupos_maximos' => 10, 'estado' => 'activo'])->assertOk();
    $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/duplicar")->assertSuccessful();
});
