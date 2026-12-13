<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * Retira el permiso `estudiantes.importar` tras eliminar la importación de estudiantes desde Excel.
 *
 * Solo borra ese permiso (y sus concesiones en cascada); no resincroniza ni toca ningún otro rol o permiso.
 * Idempotente: si ya no existe, no hace nada.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            Permission::query()->where('guard_name', 'web')->where('name', 'estudiantes.importar')->get()
                ->each(fn (Permission $permiso) => $permiso->delete());
        });
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // No recrea el permiso: la importación de estudiantes fue retirada definitivamente.
    }
};
