<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Domain\Reportes\ResumenService;
use App\Http\Controllers\Controller;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\NotificacionInterna;
use App\Support\ReniecService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PanelApiController extends Controller
{
    public function busqueda(Request $request, ResumenService $resumen): JsonResponse
    {
        return response()->json($resumen->buscar((string) $request->query('q', '')));
    }

    public function consultarDni(Request $request, ReniecService $reniec): JsonResponse
    {
        abort_unless($request->user()?->can('estudiantes.crear') || $request->user()?->can('estudiantes.editar'), 403);

        $datos = $request->validate([
            'dni' => ['required', 'regex:/^\d{8}$/'],
        ]);

        $resultado = $reniec->consultarDni($datos['dni']);
        if (! $resultado['ok']) {
            return response()->json(['message' => $resultado['message'] ?? 'No encontrado.'], 422);
        }

        return response()->json(['data' => $resultado['data'] ?? null]);
    }

    public function notificacionesRecientes(Request $request): JsonResponse
    {
        $user = $request->user();
        $esAdmin = $user?->hasRole('admin') ?? false;

        $items = NotificacionInterna::query()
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
            ->limit(10)
            ->get();

        return response()->json([
            'items' => $items->map(fn (NotificacionInterna $n): array => [
                'id' => $n->id,
                'tipo' => $n->tipo,
                'titulo' => $n->titulo,
                'mensaje' => $n->mensaje,
                'enlace' => $n->enlace,
                'leida' => (bool) ($n->getAttribute('leida') ?? false),
                'created_at' => $n->created_at?->toIso8601String(),
            ]),
        ]);
    }

    public function opcionesEstudiantes(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));

        $items = Estudiante::query()
            ->where('estado', 'activo')
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->where('dni', 'like', "%{$q}%")
                ->orWhere('nombres', 'like', "%{$q}%")
                ->orWhere('apellidos', 'like', "%{$q}%")))
            ->orderBy('apellidos')
            ->limit(20)
            ->get(['id', 'dni', 'nombres', 'apellidos']);

        return response()->json([
            'items' => $items->map(fn (Estudiante $e): array => [
                'id' => $e->id,
                'dni' => $e->dni,
                'label' => "{$e->dni} — {$e->nombre_completo}",
            ]),
        ]);
    }

    public function opcionesCursos(): JsonResponse
    {
        $cursos = Curso::query()
            ->where('estado', 'activo')
            ->with(['convocatorias' => fn ($q) => $q->whereIn('estado', ['abierta', 'en_curso'])->orderBy('fecha_inicio')])
            ->orderBy('nombre')
            ->get();

        return response()->json([
            'items' => $cursos->map(fn (Curso $c): array => [
                'id' => $c->id,
                'codigo' => $c->codigo,
                'nombre' => $c->nombre,
                'precio' => (string) $c->precio,
                'convocatorias' => $c->convocatorias->map(fn (Convocatoria $v): array => [
                    'id' => $v->id,
                    'codigo' => $v->codigo,
                    'nombre' => $v->nombre,
                    'cupos_disponibles' => $v->cuposDisponibles(),
                    'estado' => $v->estado,
                ])->values(),
            ]),
        ]);
    }
}
