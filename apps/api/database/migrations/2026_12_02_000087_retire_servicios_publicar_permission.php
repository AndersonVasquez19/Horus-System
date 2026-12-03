<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * Retira el permiso residual `servicios.publicar` tras el retiro definitivo del catálogo público de servicios
 * tecnológicos y de las cotizaciones del backend. Conserva intactas las tablas históricas en base de datos.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            Permission::query()->where('guard_name', 'web')->where('name', 'servicios.publicar')->get()
                ->each(fn (Permission $permiso) => $permiso->delete());
        });
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // No recrea el permiso: el módulo de servicios tecnológicos fue retirado definitivamente.
    }
};
