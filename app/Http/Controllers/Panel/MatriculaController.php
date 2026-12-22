<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Academico\MatriculaService;
use App\Http\Controllers\Controller;
use App\Models\Matricula;
use App\Models\MetodoPago;
use App\Support\SafeSpreadsheet;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class MatriculaController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $this->exigirPermiso($request, 'matriculas.ver');

        $estado = (string) $request->query('estado', '');
        $busqueda = trim((string) $request->query('busqueda', ''));

        $matriculas = Matricula::query()
            ->with(['estudiante:id,dni,nombres,apellidos', 'curso:id,codigo,nombre', 'convocatoria:id,codigo,nombre', 'obligacion'])
            ->when(in_array($estado, ['pendiente', 'pagada', 'anulada'], true), fn ($q) => $q->where('estado', $estado))
            ->when($busqueda !== '', fn ($q) => $q->where('codigo', 'like', "%{$busqueda}%")
                ->orWhereHas('estudiante', fn ($e) => $e->where('dni', 'like', "%{$busqueda}%")->orWhere('apellidos', 'like', "%{$busqueda}%")))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Matriculas/Index', [
            'matriculas' => $matriculas,
            'filtros' => ['estado' => $estado, 'busqueda' => $busqueda],
        ]);
    }

    public function show(Request $request, Matricula $matricula): Response
    {
        $user = $this->exigirPermiso($request, 'matriculas.ver');

        $matricula->load([
            'estudiante',
            'curso',
            'convocatoria.horarios',
            'obligacion.transacciones.metodo',
            'obligacion.transacciones.comprobantes',
            'certificados',
        ]);

        return Inertia::render('Panel/Matriculas/Show', [
            'matricula' => $matricula,
            'metodos' => MetodoPago::query()->where('activo', true)->orderBy('orden')->get(),
        ]);
    }

    public function store(Request $request, MatriculaService $service): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'matriculas.crear');

        /** @var array{estudiante_id: int, curso_id: int, convocatoria_id: int, fecha_matricula: string, monto_total?: numeric-string|float|int|null} $datos */
        $datos = $request->validate([
            'estudiante_id' => ['required', 'integer', 'exists:estudiantes,id'],
            'curso_id' => ['required', 'integer', 'exists:cursos,id'],
            'convocatoria_id' => ['required', 'integer', 'exists:convocatorias,id'],
            'fecha_matricula' => ['required', 'date'],
            'monto_total' => ['nullable', 'numeric', 'min:0', 'max:99999999.99'],
        ]);

        $matricula = $service->crear($datos, $user->id);

        return redirect()->route('admin.matriculas.show', $matricula)->with('success', "Matrícula {$matricula->codigo} registrada.");
    }

    public function anular(Request $request, Matricula $matricula, MatriculaService $service): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'matriculas.anular');

        $datos = $request->validate([
            'motivo' => ['required', 'string', 'min:5', 'max:255'],
        ]);

        $service->anular($matricula, $datos['motivo'], $user->id);

        return back()->with('success', 'Matrícula anulada y cupo liberado.');
    }

    public function constanciaPdf(Request $request, Matricula $matricula): HttpResponse
    {
        $user = $this->exigirPermiso($request, 'matriculas.ver');

        $matricula->load(['estudiante', 'curso', 'convocatoria']);
        $pdf = Pdf::loadView('pdf.constancia-matricula', [
            'matricula' => $matricula,
            'mostrarMontos' => $user->can('pagos.ver'),
            'empresa' => config('academico.empresa'),
        ]);

        return $pdf->stream("constancia-{$matricula->codigo}.pdf");
    }

    public function exportar(Request $request): StreamedResponse
    {
        $this->exigirPermiso($request, 'matriculas.exportar');

        $rows = Matricula::query()
            ->with(['estudiante', 'curso', 'convocatoria'])
            ->latest()
            ->get()
            ->map(fn (Matricula $m): array => [
                $m->codigo,
                $m->estudiante->dni,
                $m->estudiante->nombre_completo,
                $m->curso->nombre,
                $m->convocatoria->codigo,
                $m->fecha_matricula->toDateString(),
                (string) $m->monto_total,
                (string) $m->monto_pagado,
                $m->estado,
            ]);

        return SafeSpreadsheet::download(
            'matriculas-horus.xlsx',
            ['Código', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Fecha', 'Total', 'Pagado', 'Estado'],
            $rows,
            'Matrículas'
        );
    }
}
