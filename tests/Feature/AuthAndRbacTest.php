<?php

declare(strict_types=1);

use App\Domain\Seguridad\AdminProtection;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

it('permite el registro público sin asignar roles administrativos ni acceso al panel', function (): void {
    $this->post('/registro', [
        'name' => 'Visitante Nuevo',
        'email' => 'visitante@ejemplo.pe',
        'password' => 'ClaveSegura#2026',
        'password_confirmation' => 'ClaveSegura#2026',
    ])->assertRedirect(route('sitio.inicio'));

    $user = User::query()->where('email', 'visitante@ejemplo.pe')->firstOrFail();

    expect($user->roles)->toHaveCount(0);
    expect($user->hasAnyRole(RolesAndPermissionsSeeder::STAFF_ROLES))->toBeFalse();

    $this->actingAs($user)->get('/admin')->assertForbidden();
});

it('permite iniciar y cerrar sesión al personal administrativo', function (): void {
    $admin = User::factory()->create([
        'email' => 'admin@horus.test',
        'password' => bcrypt('Secret#2026'),
        'estado' => 'activo',
    ]);
    $admin->assignRole('admin');

    $this->post('/login', [
        'email' => 'admin@horus.test',
        'password' => 'Secret#2026',
    ])->assertRedirect(route('admin.tablero'));

    $this->assertAuthenticatedAs($admin);

    $this->get('/admin')->assertOk();

    $this->post('/logout')->assertRedirect(route('login'));
    $this->assertGuest();
});

it('aplica la matriz de permisos entre secretaria, coordinador y admin', function (): void {
    $secretaria = User::factory()->create(['estado' => 'activo']);
    $secretaria->assignRole('secretaria');

    $coordinador = User::factory()->create(['estado' => 'activo']);
    $coordinador->assignRole('coordinador');

    $admin = User::factory()->create(['estado' => 'activo']);
    $admin->assignRole('admin');

    $this->actingAs($secretaria)->get('/admin/estudiantes')->assertOk();
    $this->actingAs($secretaria)->get('/admin/roles')->assertForbidden();
    $this->actingAs($secretaria)->get('/admin/auditoria')->assertForbidden();

    $this->actingAs($coordinador)->get('/admin/reportes')->assertOk();
    $this->actingAs($coordinador)->get('/admin/usuarios')->assertForbidden();

    $this->actingAs($admin)->get('/admin/usuarios')->assertOk();
    $this->actingAs($admin)->get('/admin/roles')->assertOk();
    $this->actingAs($admin)->get('/admin/auditoria')->assertOk();
});

it('protege al último administrador activo y los permisos críticos del rol admin', function (): void {
    $admin = User::factory()->create(['estado' => 'activo']);
    $admin->assignRole('admin');

    expect(fn () => AdminProtection::asegurarNoUltimoAdmin($admin))
        ->toThrow(ValidationException::class);

    $admin2 = User::factory()->create(['estado' => 'activo']);
    $admin2->assignRole('admin');

    // Con otro admin activo ya no lanza excepción.
    AdminProtection::asegurarNoUltimoAdmin($admin);
    expect(true)->toBeTrue();

    /** @var Role $adminRole */
    $adminRole = Role::findByName('admin', 'web');

    expect(fn () => AdminProtection::asegurarPermisosCriticos($adminRole, ['estudiantes.ver']))
        ->toThrow(ValidationException::class);
});
