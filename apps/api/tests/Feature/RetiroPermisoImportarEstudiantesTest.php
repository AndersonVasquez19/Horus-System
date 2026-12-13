<?php

declare(strict_types=1);

namespace Tests\Feature;

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class RetiroPermisoImportarEstudiantesTest extends TestCase
{
    use RefreshDatabase;

    public function test_el_permiso_importar_estudiantes_ya_no_existe_ni_lo_siembra_el_seeder(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);

        $this->assertFalse(Permission::query()->where('name', 'estudiantes.importar')->exists());
        $this->assertNotContains('estudiantes.importar', RolesAndPermissionsSeeder::PERMISSIONS);
    }

    public function test_la_migracion_retira_el_permiso_de_una_base_ya_sembrada_sin_tocar_el_resto(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $permiso = Permission::findOrCreate('estudiantes.importar', 'web');
        Role::findByName('admin', 'web')->givePermissionTo($permiso);
        $antes = Role::findByName('admin', 'web')->permissions()->count() - 1;

        (require database_path('migrations/2026_12_13_000109_retire_estudiantes_importar_permission.php'))->up();

        $this->assertFalse(Permission::query()->where('name', 'estudiantes.importar')->exists());
        $this->assertSame($antes, Role::findByName('admin', 'web')->permissions()->count());
        $this->assertTrue(Role::findByName('admin', 'web')->hasPermissionTo('estudiantes.ver'));
    }
}
