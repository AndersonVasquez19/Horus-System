<?php

declare(strict_types=1);

namespace App\Domain\Seguridad;

use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

final class AdminProtection
{
    public static function asegurarNoUltimoAdmin(User $usuarioObjetivo, string $mensaje = 'No puedes dejar el sistema sin administradores activos.'): void
    {
        if (! $usuarioObjetivo->hasRole('admin')) {
            return;
        }

        $otrosAdmins = User::role('admin')
            ->where('id', '!=', $usuarioObjetivo->id)
            ->where('estado', 'activo')
            ->whereNull('deleted_at')
            ->count();

        if ($otrosAdmins === 0) {
            throw ValidationException::withMessages(['admin' => $mensaje]);
        }
    }

    /** @param list<string> $permisos */
    public static function asegurarPermisosCriticos(Role $role, array $permisos): void
    {
        if ($role->name !== 'admin') {
            return;
        }

        $faltantes = array_diff(RolesAndPermissionsSeeder::CRITICAL_PERMISSIONS, $permisos);
        if ($faltantes !== []) {
            throw ValidationException::withMessages([
                'permissions' => 'El rol admin debe conservar los permisos críticos: '.implode(', ', $faltantes).'.',
            ]);
        }
    }
}
