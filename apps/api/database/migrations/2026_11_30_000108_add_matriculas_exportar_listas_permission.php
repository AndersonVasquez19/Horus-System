<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Separa las listas de alumnos (curso y edición) y el historial PDF del estudiante del Excel de todas las matrículas
 * (`matriculas.exportar`): `matriculas.exportar-listas`, solo para admin.
 *
 * Aditiva e idempotente: crea el permiso y lo concede sin resincronizar los roles (no toca permisos concedidos a mano).
 */
return new class extends Migration
{
    private const PERMISO = 'matriculas.exportar-listas';

    public function up(): void
    {
        DB::transaction(function (): void {
            Permission::findOrCreate(self::PERMISO, 'web');
            Role::query()->where('name', 'admin')->where('guard_name', 'web')->first()?->givePermissionTo(self::PERMISO);
        });
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::transaction(function (): void {
            Permission::query()->where('guard_name', 'web')->where('name', self::PERMISO)->get()
                ->each(fn (Permission $permiso) => $permiso->delete());
        });
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
