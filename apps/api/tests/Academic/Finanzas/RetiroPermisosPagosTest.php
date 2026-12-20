<?php

declare(strict_types=1);

use Database\Seeders\RolesAndPermissionsSeeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

function migracionRetiroPagos(): object
{
    return require base_path('database/migrations/2026_12_21_000112_retire_pagos_exportar_cerrar_caja_permissions.php');
}

it('una instalación nueva ya no crea pagos.exportar ni pagos.cerrar_caja', function (): void {
    $this->seed(RolesAndPermissionsSeeder::class);

    expect(Permission::where('name', 'pagos.exportar')->exists())->toBeFalse()
        ->and(Permission::where('name', 'pagos.cerrar_caja')->exists())->toBeFalse()
        ->and(Role::findByName('admin', 'web')->hasPermissionTo('pagos.confirmar'))->toBeTrue();
});

it('la migración retira esos permisos de una base ya sembrada sin tocar el resto, y es repetible', function (): void {
    $this->seed(RolesAndPermissionsSeeder::class);
    $admin = Role::findByName('admin', 'web');
    foreach (['pagos.exportar', 'pagos.cerrar_caja'] as $nombre) {
        $admin->givePermissionTo(Permission::findOrCreate($nombre, 'web'));
    }
    $antes = $admin->fresh()->permissions->pluck('name')->diff(['pagos.exportar', 'pagos.cerrar_caja'])->sort()->values()->all();

    migracionRetiroPagos()->up();
    migracionRetiroPagos()->up();

    expect(Permission::whereIn('name', ['pagos.exportar', 'pagos.cerrar_caja'])->count())->toBe(0)
        ->and(Role::findByName('admin', 'web')->permissions->pluck('name')->sort()->values()->all())->toBe($antes);
});
