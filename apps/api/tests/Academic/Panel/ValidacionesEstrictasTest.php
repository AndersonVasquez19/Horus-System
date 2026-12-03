<?php

declare(strict_types=1);

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\User;
use App\Rules\NombreRol;
use App\Rules\SoloLetras;
use App\Rules\TelefonoPeru;
use App\Rules\TextoSeguro;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Support\Facades\Validator;

beforeEach(function (): void {
    $this->seed(RolesAndPermissionsSeeder::class);
});

it('valida las reglas reutilizables SoloLetras, NombreRol, TelefonoPeru y TextoSeguro', function (): void {
    expect(Validator::make(['v' => "María José O'Connor"], ['v' => [new SoloLetras]])->passes())->toBeTrue();
    expect(Validator::make(['v' => 'Juan 2'], ['v' => [new SoloLetras]])->fails())->toBeTrue();
    expect(Validator::make(['v' => '---'], ['v' => [new SoloLetras]])->fails())->toBeTrue();

    expect(Validator::make(['v' => 'coordinador_academico'], ['v' => [new NombreRol]])->passes())->toBeTrue();
    expect(Validator::make(['v' => 'rol_2'], ['v' => [new NombreRol]])->fails())->toBeTrue();
    expect(Validator::make(['v' => '<script>'], ['v' => [new NombreRol]])->fails())->toBeTrue();

    expect(Validator::make(['v' => '+51 987-654-321'], ['v' => [new TelefonoPeru]])->passes())->toBeTrue();
    expect(Validator::make(['v' => '------'], ['v' => [new TelefonoPeru]])->fails())->toBeTrue();
    expect(Validator::make(['v' => '812345678'], ['v' => [new TelefonoPeru]])->fails())->toBeTrue();

    expect(Validator::make(['v' => 'Texto limpio'], ['v' => [new TextoSeguro]])->passes())->toBeTrue();
    expect(Validator::make(['v' => 'Texto <tag>'], ['v' => [new TextoSeguro]])->fails())->toBeTrue();
    expect(Validator::make(['v' => "Línea 1\nLínea 2"], ['v' => [new TextoSeguro(multilinea: true)]])->passes())->toBeTrue();
});

it('rechaza números en nombre de usuario y en nombre de rol', function (): void {
    $admin = User::factory()->create(['name' => 'Administrador Principal'])->assignRole('admin');

    $this->panelComo($admin, 'POST', 'compartido/usuarios', [
        'name' => 'Usuario 123',
        'email' => 'nuevo@horus.pe',
        'password' => 'ClaveSegura123',
        'password_confirmation' => 'ClaveSegura123',
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name']);

    $this->panelComo($admin, 'POST', 'compartido/roles', [
        'name' => 'rol_123',
        'permissions' => [],
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name']);
});

it('rechaza teléfono sin dígitos en preferencias y solo signos en nombres de estudiante', function (): void {
    $admin = User::factory()->create(['name' => 'Administrador Principal'])->assignRole('admin');

    $this->panelComo($admin, 'PUT', 'compartido/perfil/preferencias', [
        'telefono' => '------',
        'interno' => true,
        'email' => false,
        'whatsapp' => false,
        'whatsapp_consentimiento' => false,
        'recordatorio_cuotas' => true,
        'recordatorio_sesiones' => true,
        'recordatorio_reclamaciones' => true,
        'alerta_accesos' => true,
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['telefono']);

    $this->panelComo($admin, 'POST', 'academico/estudiantes', [
        'dni' => '71234567',
        'nombres' => '---',
        'apellidos' => '...',
        'estado' => 'activo',
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['nombres', 'apellidos']);
});

it('rechaza duración excesiva en curso, fecha_inicio como array en edición, fecha futura en cierre de caja y fecha mal formateada en matrícula', function (): void {
    $admin = User::factory()->create(['name' => 'Administrador Principal'])->assignRole('admin');

    $this->panelComo($admin, 'POST', 'academico/cursos', [
        'codigo' => 'CUR-VAL',
        'nombre' => 'Curso de prueba',
        'descripcion' => 'Descripción válida de prueba.',
        'categoria' => 'tecnologia',
        'duracion_horas' => 2500,
        'precio' => 150,
        'modalidad' => 'virtual',
        'horario' => 'Lunes 19:00',
        'cupos_maximos' => 10,
        'estado' => 'activo',
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['duracion_horas']);

    $curso = Curso::create([
        'codigo' => 'CUR-OK',
        'nombre' => 'Curso Valido',
        'descripcion' => 'Descripción completa válida.',
        'categoria' => 'tecnologia',
        'duracion_horas' => 20,
        'precio' => 150,
        'modalidad' => 'virtual',
        'horario' => 'Lunes 19:00',
        'cupos_maximos' => 10,
        'cupos_disponibles' => 10,
        'estado' => 'activo',
    ]);

    $this->panelComo($admin, 'POST', 'academico/convocatorias', [
        'curso_id' => $curso->id,
        'modalidad' => 'virtual',
        'fecha_inicio' => ['2026-01-01'],
        'fecha_fin' => '2026-02-01',
        'cupos_maximos' => 10,
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['fecha_inicio']);

    $this->panelComo($admin, 'POST', 'academico/pagos/caja-diaria/cierre', [
        'fecha' => '2099-01-01',
        'declarado' => ['yape' => '0.00'],
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['fecha']);

    $est = Estudiante::create([
        'dni' => '71234568',
        'nombres' => 'Ana María',
        'apellidos' => 'Pérez Gómez',
        'estado' => 'activo',
    ]);

    $this->panelComo($admin, 'POST', 'academico/matriculas', [
        'estudiante_id' => $est->id,
        'curso_id' => $curso->id,
        'fecha_matricula' => 'yesterday',
        'estado' => 'pendiente',
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['fecha_matricula']);
});
