<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\Matricula;
use App\Models\TransaccionPago;
use App\Support\SafeSpreadsheet;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReporteController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'reportes.ver');

        $desde = (string) $request->query('desde', now('America/Lima')->startOfMonth()->toDateString());
        $hasta = (string) $request->query('hasta', now('America/Lima')->toDateString());

        $matriculas = Matricula::query()
            ->with(['estudiante:id,dni,nombres,apellidos', 'curso:id,nombre', 'convocatoria:id,codigo'])
            ->whereBetween('fecha_matricula', [$desde, $hasta])
            ->latest('fecha_matricula')
            ->get();

        $pagos = TransaccionPago::query()
            ->with(['obligacion.matricula.estudiante:id,nombres,apellidos', 'metodo:id,nombre'])
            ->where('tipo', 'pago')
            ->where('estado', 'confirmado')
            ->whereBetween('fecha_pago', [$desde, $hasta])
            ->latest('fecha_pago')
            ->get();

        return Inertia::render('Panel/Reportes/Index', [
            'filtros' => ['desde' => $desde, 'hasta' => $hasta],
            'resumen' => [
                'total_matriculas' => $matriculas->count(),
                'matriculas_pagadas' => $matriculas->where('estado', 'pagada')->count(),
                'matriculas_pendientes' => $matriculas->where('estado', 'pendiente')->count(),
                'total_recaudado' => (float) $pagos->sum(fn (TransaccionPago $t): float => (float) $t->monto),
            ],
            'matriculas' => $matriculas->take(50)->values(),
            'pagos' => $pagos->take(50)->values(),
        ]);
    }

    public function exportarExcel(Request $request): StreamedResponse
    {
        $this->exigirPermiso($request, 'reportes.exportar.excel');

        $desde = (string) $request->query('desde', now('America/Lima')->startOfMonth()->toDateString());
        $hasta = (string) $request->query('hasta', now('America/Lima')->toDateString());

        $rows = Matricula::query()
            ->with(['estudiante', 'curso', 'convocatoria'])
            ->whereBetween('fecha_matricula', [$desde, $hasta])
            ->get()
            ->map(fn (Matricula $m): array => [
                $m->codigo,
                $m->fecha_matricula->toDateString(),
                $m->estudiante->dni,
                $m->estudiante->nombre_completo,
                $m->curso->nombre,
                $m->convocatoria->codigo,
                (string) $m->monto_total,
                (string) $m->monto_pagado,
                $m->estado,
            ]);

        return SafeSpreadsheet::download(
            "reporte-matriculas-{$desde}-{$hasta}.xlsx",
            ['Código', 'Fecha', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Total', 'Pagado', 'Estado'],
            $rows,
            'Reporte'
        );
    }

    public function exportarPdf(Request $request): HttpResponse
    {
        $this->exigirPermiso($request, 'reportes.exportar.pdf');

        $desde = (string) $request->query('desde', now('America/Lima')->startOfMonth()->toDateString());
        $hasta = (string) $request->query('hasta', now('America/Lima')->toDateString());

        $matriculas = Matricula::query()
            ->with(['estudiante', 'curso', 'convocatoria'])
            ->whereBetween('fecha_matricula', [$desde, $hasta])
            ->get();

        $pdf = Pdf::loadView('pdf.reporte-matriculas', [
            'matriculas' => $matriculas,
            'desde' => $desde,
            'hasta' => $hasta,
            'empresa' => config('academico.empresa'),
        ])->setPaper('a4', 'landscape');

        return $pdf->stream("reporte-matriculas-{$desde}-{$hasta}.pdf");
    }
}
