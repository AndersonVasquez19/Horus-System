<?php

declare(strict_types=1);

use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/*
 * Fase 3 de la auditoría de las secciones académicas (30/11/2026): validaciones de fechas, estados y consulta de DNI.
 */

beforeEach(function (): void {
    // Hoy fijo en Lima para que las fechas de las pruebas no dependan del reloj.
    $this->travelTo(Carbon::parse('2026-11-30 15:00:00', 'UTC'));
});

function f3Curso(string $codigo, array $atributos = []): Curso
{
    return Curso::create([
        'codigo' => $codigo, 'nombre' => "Curso {$codigo}", 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => '100.00', 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo', ...$atributos,
    ]);
}

function f3Edicion(Curso $curso, string $estado, string $inicio, string $fin): Convocatoria
{
    return Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-F3-'.Str::random(5), 'curso_id' => $curso->id, 'modalidad' => 'virtual',
        'fecha_inicio' => $inicio, 'fecha_fin' => $fin, 'cupos_maximos' => 5, 'cupos_disponibles' => 5, 'estado' => $estado, 'revision' => 1,
    ]);
}

function f3Estudiante(string $dni): Estudiante
{
    return Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
}

test('no se registra una matrícula con fecha posterior al fin de su edición', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f3Curso('F3-MAT');
    // Edición que sigue «en curso» aunque ya terminó (no hay cambio de estado automático).
    $edicion = f3Edicion($curso, 'en_curso', '2026-10-01', '2026-11-20');
    $datos = ['estudiante_id' => f3Estudiante('72000001')->id, 'curso_id' => $curso->id, 'convocatoria' => $edicion->identificador, 'estado' => 'pendiente'];

    $this->panelComo($admin, 'POST', 'academico/matriculas', [...$datos, 'fecha_matricula' => '2026-11-25'])
        ->assertUnprocessable()->assertJsonValidationErrors('fecha_matricula');
    $this->panelComo($admin, 'POST', 'academico/matriculas', [...$datos, 'fecha_matricula' => '2026-11-15'])->assertSuccessful();
});

test('al editar una matrícula la fecha no puede ser futura, anterior a 2020 ni posterior al fin de su edición', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f3Curso('F3-UPD');
    $edicion = f3Edicion($curso, 'en_curso', '2026-10-01', '2026-11-20');
    $est = f3Estudiante('72000002');
    $m = Matricula::create(['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'convocatoria_id' => $edicion->id, 'fecha_matricula' => '2026-10-05', 'estado' => 'pendiente']);
    $datos = ['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'estado' => 'pendiente'];

    foreach (['2026-12-15', '2019-12-31', '2026-11-25'] as $fecha) {
        $this->panelComo($admin, 'PUT', "academico/matriculas/{$m->id}", [...$datos, 'fecha_matricula' => $fecha])
            ->assertUnprocessable()->assertJsonValidationErrors('fecha_matricula');
    }
    $this->panelComo($admin, 'PUT', "academico/matriculas/{$m->id}", [...$datos, 'fecha_matricula' => '2026-10-06'])->assertOk();
});

test('una edición abierta no termina en el pasado ni mueve su inicio si tiene matriculados', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f3Curso('F3-EDI');
    $edicion = f3Edicion($curso, 'abierta', '2026-12-10', '2027-01-10');
    $base = ['modalidad' => 'virtual', 'cupos_maximos' => 5, 'fecha_inicio' => '2026-12-10', 'fecha_fin' => '2027-01-10'];
    $editar = fn (array $cambios) => $this->panelComo($admin, 'PUT', "academico/convocatorias/{$edicion->identificador}", [...$base, ...$cambios], ['If-Match' => $edicion->fresh()->etag()]);

    $editar(['fecha_inicio' => '2026-11-01', 'fecha_fin' => '2026-11-15'])->assertUnprocessable()->assertJsonValidationErrors('fecha_fin');

    Matricula::create(['estudiante_id' => f3Estudiante('72000003')->id, 'curso_id' => $curso->id, 'convocatoria_id' => $edicion->id, 'fecha_matricula' => '2026-11-20', 'estado' => 'pendiente']);
    $editar(['fecha_inicio' => '2026-12-12'])->assertUnprocessable()->assertJsonValidationErrors('fecha_inicio');
    // Mover solo el fin hacia adelante sigue permitido.
    $editar(['fecha_fin' => '2027-01-20'])->assertOk();
});

test('un curso con ediciones abiertas no se inactiva ni se archiva', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f3Curso('F3-CUR');
    $edicion = f3Edicion($curso, 'abierta', '2026-12-10', '2027-01-10');
    $datos = [
        'codigo' => 'F3-CUR', 'nombre' => 'Curso F3-CUR', 'descripcion' => 'Descripción del curso F3', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => '100.00', 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10,
    ];

    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", [...$datos, 'estado' => 'inactivo'])
        ->assertUnprocessable()->assertJsonValidationErrors('estado');
    $this->panelComo($admin, 'DELETE', "academico/cursos/{$curso->id}")->assertStatus(409);
    expect($curso->fresh()->estado)->toBe('activo')->and($curso->fresh()->trashed())->toBeFalse();

    $edicion->forceFill(['estado' => 'cerrada'])->save();
    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", [...$datos, 'estado' => 'inactivo'])->assertOk();
});

test('la consulta de DNI rechaza 00000000 y, si ya es estudiante, responde con su ficha sin llamar al proveedor', function (): void {
    Http::fake();
    $admin = $this->usuarioConRol('admin');
    $est = f3Estudiante('27427864');

    $this->panelComo($admin, 'POST', 'academico/consultas/dni', ['dni' => '00000000'])->assertUnprocessable()->assertJsonValidationErrors('dni');
    $this->panelComo($admin, 'POST', 'academico/consultas/dni', ['dni' => '27427864'])->assertOk()
        ->assertJsonPath('data.ya_registrado_como_estudiante', true)
        ->assertJsonPath('data.estudiante_id', $est->id)
        ->assertJsonPath('data.estudiante_activo', true)
        ->assertJsonPath('data.nombres', 'Ana');

    Http::assertNothingSent();
});
