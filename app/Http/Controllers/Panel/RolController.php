<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Seguridad\AdminProtection;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

final class RolController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'roles.ver');

        return Inertia::render('Panel/Roles/Index', [
            'roles' => Role::with('permissions:id,name')->orderBy('name')->get(),
            'permisos' => Permission::query()->orderBy('name')->pluck('name'),
        ]);
    }

    public function update(Request $request, Role $role): RedirectResponse
    {
        $this->exigirPermiso($request, 'roles.editar');

        $datos = $request->validate([
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        /** @var list<string> $permisos */
        $permisos = array_values(array_unique($datos['permissions']));
        AdminProtection::asegurarPermisosCriticos($role, $permisos);

        $role->syncPermissions($permisos);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return back()->with('success', "Permisos del rol «{$role->name}» actualizados.");
    }
}
