<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Support\Auditoria;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class ConvocatoriaController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'convocatorias.ver');

        $estado = (string) $request->query('estado', '');
        $modalidad = (string) $request->query('modalidad', '');
        $busqueda = trim((string) $request->query('busqueda', ''));
        $convocatorias = Convocatoria::query()
            ->with(['curso:id,codigo,nombre', 'horarios'])
            ->when(in_array($estado, ['borrador', 'abierta', 'en_curso', 'finalizada', 'cancelada'], true), fn ($q) => $q->where('estado', $estado))
            ->when(in_array($modalidad, ['presencial', 'virtual'], true), fn ($q) => $q->where('modalidad', $modalidad))
            ->when($busqueda !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('codigo', 'like', "%{$busqueda}%")
                ->orWhere('nombre', 'like', "%{$busqueda}%")
                ->orWhereHas('curso', fn ($c) => $c->where('nombre', 'like', "%{$busqueda}%"))))
            ->orderByDesc('fecha_inicio')
            ->paginate(15)
            ->withQueryString();

        $cuposMaximosRaw = config('academico.cupos_maximos', 10);
        $cuposMaximos = is_numeric($cuposMaximosRaw) ? (int) $cuposMaximosRaw : 10;

        return Inertia::render('Panel/Convocatorias/Index', [
            'convocatorias' => $convocatorias,
            'cursos' => Curso::query()->where('estado', 'activo')->orderBy('nombre')->get(['id', 'codigo', 'nombre']),
            'cupos_maximos' => $cuposMaximos,
            'filtros' => ['estado' => $estado, 'modalidad' => $modalidad, 'busqueda' => $busqueda],
        ]);
    }

    public function show(Request $request, string $identificador): Response
    {
        $this->exigirPermiso($request, 'convocatorias.ver');

        $convocatoria = Convocatoria::query()
            ->where('identificador', $identificador)
            ->with(['curso', 'horarios', 'matriculas.estudiante', 'matriculas.obligacion'])
            ->firstOrFail();

        return Inertia::render('Panel/Convocatorias/Show', [
            'convocatoria' => $convocatoria,
            'tiene_enlace_virtual' => $convocatoria->getRawOriginal('enlace_virtual_cifrado') !== null,
        ]);
    }

    public function enlaceVirtual(Request $request, string $identificador): JsonResponse
    {
        $this->exigirPermiso($request, 'convocatorias.editar');

        $conv = Convocatoria::where('identificador', $identificador)->firstOrFail();

        Auditoria::registrar(
            'convocatoria_enlace_revelado',
            'convocatoria',
            $conv->identificador,
            "Consulta de enlace virtual de {$conv->codigo}."
        );

        return response()->json([
            'enlace_virtual' => $conv->enlace_virtual_cifrado,
        ], 200, ['Cache-Control' => 'no-store, private']);
    }

    public function actualizarEnlaceVirtual(Request $request, string $identificador): RedirectResponse
    {
        $this->exigirPermiso($request, 'convocatorias.editar');

        $datos = $request->validate([
            'enlace_virtual' => ['nullable', 'url', 'max:500'],
        ]);

        $conv = Convocatoria::where('identificador', $identificador)->firstOrFail();
        $conv->update(['enlace_virtual_cifrado' => $datos['enlace_virtual'] ?? null]);

        Auditoria::registrar(
            'convocatoria_enlace_actualizado',
            'convocatoria',
            $conv->identificador,
            "Enlace virtual actualizado para {$conv->codigo}."
        );

        return back()->with('success', 'Enlace virtual privado actualizado.');
    }

    public function store(Request $request): RedirectResponse
    {
        $this->exigirPermiso($request, 'convocatorias.crear');

        $maxCuposRaw = config('academico.cupos_maximos', 10);
        $maxCupos = is_numeric($maxCuposRaw) ? (int) $maxCuposRaw : 10;
        $datos = $request->validate([
            'curso_id' => ['required', 'exists:cursos,id'],
            'codigo' => ['required', 'string', 'max:40', 'unique:convocatorias,codigo'],
            'nombre' => ['required', 'string', 'max:160'],
            'modalidad' => ['required', 'in:presencial,virtual'],
            'enlace_virtual' => ['nullable', 'url', 'max:500'],
            'fecha_inicio' => ['required', 'date'],
            'fecha_fin' => ['required', 'date', 'after_or_equal:fecha_inicio'],
            'cupos_maximos' => ['required', 'integer', 'min:1', "max:{$maxCupos}"],
            'abrir' => ['boolean'],
        ]);

        $conv = Convocatoria::create([
            'curso_id' => $datos['curso_id'],
            'codigo' => $datos['codigo'],
            'nombre' => $datos['nombre'],
            'modalidad' => $datos['modalidad'],
            'enlace_virtual_cifrado' => $datos['enlace_virtual'] ?? null,
            'fecha_inicio' => $datos['fecha_inicio'],
            'fecha_fin' => $datos['fecha_fin'],
            'cupos_maximos' => $datos['cupos_maximos'],
            'cupos_ocupados' => 0,
            'estado' => ! empty($datos['abrir']) ? 'abierta' : 'borrador',
        ]);

        Auditoria::registrar('convocatoria_creada', 'convocatoria', $conv->identificador, "Convocatoria {$conv->codigo} creada.");

        return back()->with('success', 'Convocatoria creada correctamente.');
    }

    public function updateEstado(Request $request, string $identificador): RedirectResponse
    {
        $this->exigirPermiso($request, 'convocatorias.cerrar');

        $datos = $request->validate([
            'estado' => ['required', 'in:borrador,abierta,en_curso,finalizada,cancelada'],
        ]);

        $conv = Convocatoria::where('identificador', $identificador)->firstOrFail();
        $conv->update(['estado' => $datos['estado']]);

        Auditoria::registrar('convocatoria_estado', 'convocatoria', $conv->identificador, "Estado cambiado a {$datos['estado']}.");

        return back()->with('success', 'Estado de convocatoria actualizado.');
    }

    public function guardarHorarios(Request $request, string $identificador): RedirectResponse
    {
        $this->exigirPermiso($request, 'convocatorias.editar');

        $datos = $request->validate([
            'horarios' => ['required', 'array', 'max:14'],
            'horarios.*.dia' => ['required', 'in:lunes,martes,miercoles,jueves,viernes,sabado,domingo'],
            'horarios.*.hora_inicio' => ['required', 'date_format:H:i'],
            'horarios.*.hora_fin' => ['required', 'date_format:H:i'],
        ]);

        $conv = Convocatoria::where('identificador', $identificador)->firstOrFail();
        $conv->horarios()->delete();
        foreach ($datos['horarios'] as $h) {
            $conv->horarios()->create($h);
        }

        return back()->with('success', 'Horarios guardados correctamente.');
    }
}
