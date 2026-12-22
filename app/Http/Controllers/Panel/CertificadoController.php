<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Certificados\CertificadoService;
use App\Http\Controllers\Controller;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Support\QrGenerator;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

final class CertificadoController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'certificados.ver');

        $busqueda = trim((string) $request->query('busqueda', ''));
        $estado = (string) $request->query('estado', '');

        $certificados = Certificado::query()
            ->with(['matricula:id,codigo'])
            ->when($busqueda !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('codigo', 'like', "%{$busqueda}%")
                ->orWhere('estudiante_dni', 'like', "%{$busqueda}%")
                ->orWhere('estudiante_nombre', 'like', "%{$busqueda}%")
                ->orWhere('curso_nombre', 'like', "%{$busqueda}%")))
            ->when(in_array($estado, ['emitido', 'anulado'], true), fn ($q) => $q->where('estado', $estado))
            ->latest('fecha_emision')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Certificados/Index', [
            'certificados' => $certificados,
            'filtros' => ['busqueda' => $busqueda, 'estado' => $estado],
        ]);
    }

    public function emitir(Request $request, Matricula $matricula, CertificadoService $service): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'certificados.emitir');

        $cert = $service->emitir($matricula, $user->id);

        return back()->with('success', "Certificado {$cert->codigo} emitido correctamente.");
    }

    public function anular(Request $request, Certificado $certificado, CertificadoService $service): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'certificados.anular');

        $datos = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:255']]);
        $service->anular($certificado, $datos['motivo'], $user->id);

        return back()->with('success', 'Certificado anulado.');
    }

    public function pdf(Request $request, Certificado $certificado): HttpResponse
    {
        $this->exigirPermiso($request, 'certificados.ver');

        $qrUrl = route('verificacion.certificado', ['codigo' => $certificado->codigo]);
        $pdf = Pdf::loadView('pdf.certificado', [
            'certificado' => $certificado,
            'qrDataUri' => QrGenerator::svgDataUri($qrUrl),
            'verificacionUrl' => $qrUrl,
            'empresa' => config('academico.empresa'),
        ])->setPaper('a4', 'landscape');

        return $pdf->stream("certificado-{$certificado->codigo}.pdf");
    }
}
