<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Seguridad\AdminProtection;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Auditoria;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

final class UsuarioController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'usuarios.ver');

        $usuarios = User::with('roles:id,name')
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Usuarios/Index', [
            'usuarios' => $usuarios,
            'roles' => Role::query()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->exigirPermiso($request, 'usuarios.crear');

        $datos = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', Password::defaults()],
            'role' => ['required', 'string', 'exists:roles,name'],
        ]);

        $user = User::create([
            'name' => $datos['name'],
            'email' => strtolower(trim($datos['email'])),
            'password' => Hash::make($datos['password']),
            'estado' => 'activo',
        ]);
        $user->assignRole($datos['role']);

        Auditoria::registrar('usuario_creado', 'user', $user->id, "Usuario {$user->email} creado con rol {$datos['role']}.");

        return back()->with('success', 'Usuario creado correctamente.');
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $actor = $this->exigirPermiso($request, 'usuarios.editar');

        $datos = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'estado' => ['required', 'in:activo,suspendido,inactivo'],
            'role' => ['nullable', 'string', 'exists:roles,name'],
        ]);

        if ($datos['estado'] !== 'activo') {
            AdminProtection::asegurarNoUltimoAdmin($user);
        }

        if (! empty($datos['role']) && $actor->can('usuarios.asignar-roles')) {
            if ($datos['role'] !== 'admin' && $user->hasRole('admin')) {
                AdminProtection::asegurarNoUltimoAdmin($user);
            }
            $user->syncRoles([$datos['role']]);
        }

        $user->update([
            'name' => $datos['name'],
            'estado' => $datos['estado'],
        ]);

        Auditoria::registrar('usuario_editado', 'user', $user->id, "Usuario {$user->email} actualizado.");

        return back()->with('success', 'Usuario actualizado.');
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        $actor = $this->exigirPermiso($request, 'usuarios.eliminar');

        if ($user->id === $actor->id) {
            return back()->with('error', 'No puedes eliminar tu propia cuenta.');
        }

        AdminProtection::asegurarNoUltimoAdmin($user);
        $user->delete();

        Auditoria::registrar('usuario_eliminado', 'user', $user->id, "Usuario {$user->email} eliminado.");

        return back()->with('success', 'Usuario eliminado.');
    }
}
