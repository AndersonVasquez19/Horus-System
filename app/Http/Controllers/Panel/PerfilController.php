<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

final class PerfilController extends Controller
{
    public function show(Request $request): Response
    {
        return Inertia::render('Panel/Perfil/Show', [
            'perfil' => [
                'name' => $request->user()?->name,
                'email' => $request->user()?->email,
                'telefono' => $request->user()?->telefono,
                'notificar_correo' => (bool) $request->user()?->notificar_correo,
                'notificar_whatsapp' => (bool) $request->user()?->notificar_whatsapp,
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_if($user === null, 401);

        $datos = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'telefono' => ['nullable', 'string', 'max:25'],
            'notificar_correo' => ['boolean'],
            'notificar_whatsapp' => ['boolean'],
            'password' => ['nullable', 'confirmed', Password::defaults()],
        ]);

        $user->fill([
            'name' => $datos['name'],
            'telefono' => $datos['telefono'] ?? null,
            'notificar_correo' => (bool) ($datos['notificar_correo'] ?? true),
            'notificar_whatsapp' => (bool) ($datos['notificar_whatsapp'] ?? false),
        ]);

        if (! empty($datos['password'])) {
            $user->password = Hash::make($datos['password']);
        }

        $user->save();

        return back()->with('success', 'Perfil actualizado correctamente.');
    }
}
