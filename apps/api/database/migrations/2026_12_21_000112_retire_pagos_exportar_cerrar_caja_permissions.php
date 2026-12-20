<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * Retira los permisos `pagos.exportar` y `pagos.cerrar_caja`: ninguna ruta ni pantalla los exige (el cierre de caja
 * ya no existe y no hay exportación de pagos). Las filas ocultas de módulos ya retirados (sesiones, asistencias,
 * calificaciones…) se dejan: pruebas y migraciones antiguas las siguen leyendo.
 *
 * Solo borra esos permisos (y sus concesiones en cascada); no resincroniza ni toca ningún otro rol o permiso.
 * Idempotente: si ya no existen, no hace nada.
 */
return new class extends Migration
{
    private const PERMISOS = [
        'pagos.exportar',
        'pagos.cerrar_caja',
    ];

    public function up(): void
    {
        DB::transaction(function (): void {
            Permission::query()->where('guard_name', 'web')->whereIn('name', self::PERMISOS)->get()
                ->each(fn (Permission $permiso) => $permiso->delete());
        });
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // No recrea los permisos: fueron retirados definitivamente.
    }
};
