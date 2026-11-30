<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Models\Estudiante;
use App\Models\NotaEstudiante;
use App\Models\User;
use App\Services\NotasEstudiante;
use App\Support\Entrada;
use App\Support\Panel\Listado;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

/**
 * Notas internas de seguimiento del estudiante: se listan con `estudiantes.ver` y se agregan con `estudiantes.crear` o
 * `estudiantes.editar`.
 */
final class NotaEstudianteController extends Controller implements HasMiddleware
{
    public function __construct(private readonly NotasEstudiante $notas) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:estudiantes.ver', only: ['index']),
            new Middleware('permission:estudiantes.crear|estudiantes.editar', only: ['store']),
        ];
    }

    public function index(Request $request, int $estudiante): JsonResponse
    {
        $consulta = $this->notas->consulta(Estudiante::withTrashed()->findOrFail($estudiante));

        return Listado::responder(
            Listado::paginar($consulta, $request),
            fn (NotaEstudiante $nota): array => $this->notas->representar($nota),
            '-creado',
        )->header('Cache-Control', 'no-store, private');
    }

    public function store(Request $request, int $estudiante): JsonResponse
    {
        $datos = $request->validate(['texto' => ['required', 'string', 'min:3', 'max:500', 'not_regex:/[<>]/u']], [
            'texto.required' => 'Escribe la nota.',
            'texto.min' => 'La nota debe tener al menos 3 caracteres.',
            'texto.max' => 'La nota admite hasta 500 caracteres.',
            'texto.not_regex' => 'La nota no puede contener etiquetas HTML.',
        ]);
        /** @var User $actor */
        $actor = $request->user();

        return response()->json(['data' => $this->notas->agregar($actor, Estudiante::query()->findOrFail($estudiante), Entrada::texto($datos['texto']))], 201);
    }
}
