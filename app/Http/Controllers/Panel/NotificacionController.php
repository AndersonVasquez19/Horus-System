<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\NotificacionInterna;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class NotificacionController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $esAdmin = $user?->hasRole('admin') ?? false;

        $notificaciones = NotificacionInterna::query()
            ->where(function ($q) use ($user, $esAdmin): void {
                $q->where('audiencia', 'todos');
                if ($esAdmin) {
                    $q->orWhere('audiencia', 'admin');
                }
                if ($user !== null) {
                    $q->orWhere(fn ($w) => $w->where('audiencia', 'usuario')->where('user_id', $user->id));
                }
            })
            ->withExists(['lectores as leida' => fn ($q) => $q->where('users.id', $user?->id)])
            ->latest()
            ->paginate(20);

        return Inertia::render('Panel/Notificaciones/Index', [
            'notificaciones' => $notificaciones,
        ]);
    }

    public function marcarLeida(Request $request, NotificacionInterna $notificacion): RedirectResponse
    {
        $user = $request->user();
        abort_if($user === null, 401);

        DB::table('notificacion_lecturas')->updateOrInsert(
            ['notificacion_id' => $notificacion->id, 'user_id' => $user->id],
            ['leida_at' => now()],
        );

        return back();
    }

    public function marcarTodasLeidas(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_if($user === null, 401);
        $esAdmin = $user->hasRole('admin');

        $ids = NotificacionInterna::query()
            ->where(function ($q) use ($user, $esAdmin): void {
                $q->where('audiencia', 'todos');
                if ($esAdmin) {
                    $q->orWhere('audiencia', 'admin');
                }
                $q->orWhere(fn ($w) => $w->where('audiencia', 'usuario')->where('user_id', $user->id));
            })
            ->pluck('id');

        $ahora = now();
        foreach ($ids as $id) {
            DB::table('notificacion_lecturas')->updateOrInsert(
                ['notificacion_id' => $id, 'user_id' => $user->id],
                ['leida_at' => $ahora],
            );
        }

        return back()->with('success', 'Todas las notificaciones marcadas como leídas.');
    }
}
