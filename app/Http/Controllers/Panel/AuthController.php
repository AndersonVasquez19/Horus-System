<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Auditoria;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class AuthController extends Controller
{
    public function showLogin(): Response
    {
        return Inertia::render('Acceso/Login');
    }

    public function login(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'remember' => ['boolean'],
        ]);

        $email = strtolower(trim($datos['email']));
        $user = User::where('email', $email)->first();

        if ($user !== null && $user->estaBloqueado()) {
            throw ValidationException::withMessages([
                'email' => 'Tu cuenta se encuentra bloqueada temporalmente. Intenta más tarde.',
            ]);
        }

        if ($user !== null && ! $user->estaActivo()) {
            throw ValidationException::withMessages([
                'email' => 'Tu cuenta está inactiva o suspendida.',
            ]);
        }

        $lockKey = 'login-fail:'.sha1($email.'|'.($request->ip() ?? ''));

        if (! Auth::attempt(['email' => $email, 'password' => $datos['password']], (bool) ($datos['remember'] ?? false))) {
            RateLimiter::hit($lockKey, 900);
            if ($user !== null && RateLimiter::attempts($lockKey) >= 5) {
                $user->update(['bloqueado_hasta' => now()->addMinutes(15)]);
                Auditoria::registrar('usuario_bloqueado', 'user', $user->id, 'Cuenta bloqueada 15 min por intentos fallidos.', request: $request, userId: $user->id);
            }
            throw ValidationException::withMessages([
                'email' => 'Las credenciales ingresadas no coinciden con nuestros registros.',
            ]);
        }

        RateLimiter::clear($lockKey);
        $request->session()->regenerate();
        /** @var User $autenticado */
        $autenticado = Auth::user();
        $autenticado->update(['last_login_at' => now()]);

        Auditoria::registrar('login', 'user', $autenticado->id, 'Inicio de sesión en el panel.', request: $request, userId: $autenticado->id);

        if ($autenticado->hasAnyRole(RolesAndPermissionsSeeder::STAFF_ROLES)) {
            return redirect()->intended(route('admin.tablero'));
        }

        return redirect()->route('sitio.inicio')->with('info', 'Has iniciado sesión correctamente. El acceso al panel es solo para personal autorizado.');
    }

    public function showRegistro(): Response
    {
        return Inertia::render('Acceso/Registro');
    }

    public function registrar(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()],
        ]);

        // El registro público jamás asigna roles administrativos ni de personal.
        $user = User::create([
            'name' => trim($datos['name']),
            'email' => strtolower(trim($datos['email'])),
            'password' => Hash::make($datos['password']),
            'estado' => 'activo',
        ]);

        Auth::login($user);
        $request->session()->regenerate();

        return redirect()->route('sitio.inicio')->with('success', 'Tu cuenta fue creada correctamente.');
    }

    public function logout(Request $request): RedirectResponse
    {
        $userId = Auth::id();
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        if ($userId !== null) {
            Auditoria::registrar('logout', 'user', $userId, 'Cierre de sesión.', request: $request, userId: (int) $userId);
        }

        return redirect()->route('login');
    }

    public function showRecuperar(): Response
    {
        return Inertia::render('Acceso/RecuperarContrasena');
    }

    public function solicitarRecuperacion(Request $request): RedirectResponse
    {
        $request->validate(['email' => ['required', 'email']]);

        Password::sendResetLink($request->only('email'));

        return back()->with('success', 'Si el correo existe en nuestro sistema, recibirás un enlace para restablecer tu contraseña.');
    }

    public function showRestablecer(Request $request, string $token): Response
    {
        return Inertia::render('Acceso/RestablecerContrasena', [
            'token' => $token,
            'email' => (string) $request->query('email', ''),
        ]);
    }

    public function restablecer(Request $request): RedirectResponse
    {
        $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()],
        ]);

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password): void {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'debe_cambiar_password' => false,
                ])->setRememberToken(Str::random(60));
                $user->save();
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            $statusKey = is_string($status) ? $status : 'passwords.token';
            throw ValidationException::withMessages(['email' => __($statusKey)]);
        }

        return redirect()->route('login')->with('success', 'Contraseña restablecida. Ya puedes iniciar sesión.');
    }
}
