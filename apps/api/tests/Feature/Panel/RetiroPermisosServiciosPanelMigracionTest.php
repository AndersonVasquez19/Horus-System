<?php

declare(strict_types=1);

namespace Tests\Feature\Panel;

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Migraciones 000086 y 000087: retiro total de permisos de servicios tecnológicos, incluido `servicios.publicar`.
 */
final class RetiroPermisosServiciosPanelMigracionTest extends TestCase
{
    use RefreshDatabase;

    private const RETIRADOS = ['panel.servicios.acceder', 'servicios.ver', 'servicios.crear', 'servicios.editar', 'servicios.publicar'];

    private function migracion(): Migration
    {
        return require database_path('migrations/2026_12_02_000087_retire_servicios_publicar_permission.php');
    }

    public function test_el_seeder_ya_no_crea_permisos_de_servicios(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);

        $this->assertSame(0, Permission::query()->whereIn('name', self::RETIRADOS)->count());
        $this->assertFalse(Role::findByName('admin', 'web')->permissions()->where('name', 'servicios.publicar')->exists());
    }

    public function test_la_migracion_retira_servicios_publicar_sin_afectar_otros_permisos(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        Permission::findOrCreate('servicios.publicar', 'web');
        Role::findByName('admin', 'web')->givePermissionTo('servicios.publicar');
        Role::findByName('secretaria', 'web')->givePermissionTo('cursos.editar');
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $antes = Permission::query()->count() - 1;

        $this->migracion()->up();

        $this->assertSame(0, Permission::query()->where('name', 'servicios.publicar')->count());
        $this->assertSame($antes, Permission::query()->count());
        $this->assertTrue(Role::findByName('secretaria', 'web')->hasPermissionTo('cursos.editar'));
    }

    public function test_repetirla_y_revertirla_no_fallan_ni_recrean_nada(): void
    {
        $this->migracion()->up();
        $this->migracion()->up();
        $this->migracion()->down();

        $this->assertSame(0, Permission::query()->where('name', 'servicios.publicar')->count());
    }

    public function test_rutas_publicas_de_servicios_y_cotizaciones_responden_404(): void
    {
        $token = str_repeat('t', 40);
        config(['horus-web.service_token' => $token]);

        foreach ([
            ['GET', '/api/public/v1/servicios'],
            ['GET', '/api/public/v1/paginas/cableado-estructurado'],
            ['GET', '/api/public/v1/cotizaciones/formulario'],
            ['POST', '/api/public/v1/cotizaciones'],
        ] as [$metodo, $ruta]) {
            $this->withHeaders(['X-Horus-Web-Token' => $token])
                ->json($metodo, $ruta)
                ->assertNotFound();
        }
    }
}
