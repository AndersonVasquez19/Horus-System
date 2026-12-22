<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Academico\PurgaEstudianteService;
use App\Http\Controllers\Controller;
use App\Models\Estudiante;
use App\Support\Auditoria;
use App\Support\SafeSpreadsheet;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class EstudianteController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'estudiantes.ver');

        $busqueda = trim((string) $request->query('busqueda', ''));
        $estado = (string) $request->query('estado', '');

        $estudiantes = Estudiante::query()
            ->when($busqueda !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('dni', 'like', "%{$busqueda}%")
                ->orWhere('nombres', 'like', "%{$busqueda}%")
                ->orWhere('apellidos', 'like', "%{$busqueda}%")
                ->orWhere('email', 'like', "%{$busqueda}%")))
            ->when(in_array($estado, ['activo', 'inactivo'], true), fn ($q) => $q->where('estado', $estado))
            ->withCount('matriculas')
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Estudiantes/Index', [
            'estudiantes' => $estudiantes,
            'filtros' => ['busqueda' => $busqueda, 'estado' => $estado],
        ]);
    }

    public function show(Request $request, Estudiante $estudiante): Response
    {
        $this->exigirPermiso($request, 'estudiantes.ver');

        $estudiante->load(['matriculas.curso', 'matriculas.convocatoria', 'matriculas.obligacion', 'certificados']);

        return Inertia::render('Panel/Estudiantes/Show', [
            'estudiante' => $estudiante,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->exigirPermiso($request, 'estudiantes.crear');

        $datos = $request->validate([
            'dni' => ['required', 'regex:/^\d{8}$/', 'unique:estudiantes,dni'],
            'nombres' => ['required', 'string', 'max:120'],
            'apellidos' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:160'],
            'telefono' => ['nullable', 'string', 'max:25'],
            'direccion' => ['nullable', 'string', 'max:255'],
            'fecha_nacimiento' => ['nullable', 'date'],
            'reniec_estado' => ['nullable', 'in:verificado,manual'],
        ]);

        $estudiante = Estudiante::create($datos + ['estado' => 'activo']);

        Auditoria::registrar('estudiante_creado', 'estudiante', $estudiante->id, "Estudiante DNI {$estudiante->dni} registrado.");

        return back()->with('success', 'Estudiante registrado correctamente.');
    }

    public function update(Request $request, Estudiante $estudiante): RedirectResponse
    {
        $this->exigirPermiso($request, 'estudiantes.editar');

        $datos = $request->validate([
            'nombres' => ['required', 'string', 'max:120'],
            'apellidos' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:160'],
            'telefono' => ['nullable', 'string', 'max:25'],
            'direccion' => ['nullable', 'string', 'max:255'],
            'fecha_nacimiento' => ['nullable', 'date'],
            'estado' => ['required', 'in:activo,inactivo'],
        ]);

        $estudiante->update($datos);

        Auditoria::registrar('estudiante_editado', 'estudiante', $estudiante->id, "Estudiante DNI {$estudiante->dni} actualizado.");

        return back()->with('success', 'Datos del estudiante actualizados.');
    }

    public function destroy(Request $request, Estudiante $estudiante, PurgaEstudianteService $purga): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'estudiantes.eliminar');

        $purga->purgar($estudiante, $user->id);

        return redirect()->route('admin.estudiantes.index')->with('success', 'Estudiante y todo su historial eliminados definitivamente.');
    }

    public function exportar(Request $request): StreamedResponse
    {
        $this->exigirPermiso($request, 'estudiantes.ver');

        $rows = Estudiante::query()
            ->orderBy('apellidos')
            ->get()
            ->map(fn (Estudiante $e): array => [
                $e->dni,
                $e->nombres,
                $e->apellidos,
                $e->email ?? '',
                $e->telefono ?? '',
                $e->estado,
            ]);

        return SafeSpreadsheet::download(
            'estudiantes-horus.xlsx',
            ['DNI', 'Nombres', 'Apellidos', 'Correo', 'Teléfono', 'Estado'],
            $rows,
            'Estudiantes'
        );
    }
}
