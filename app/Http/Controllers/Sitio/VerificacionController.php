<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sitio;

use App\Http\Controllers\Controller;
use App\Models\Certificado;
use Inertia\Inertia;
use Inertia\Response;

final class VerificacionController extends Controller
{
    public function show(string $codigo): Response
    {
        $certificado = Certificado::query()
            ->where('codigo', strtoupper(trim($codigo)))
            ->first();

        return Inertia::render('Verificacion/Certificado', [
            'codigo' => strtoupper(trim($codigo)),
            'certificado' => $certificado ? [
                'codigo' => $certificado->codigo,
                'estudiante_nombre' => $certificado->estudiante_nombre,
                'curso_nombre' => $certificado->curso_nombre,
                'duracion_horas' => $certificado->duracion_horas,
                'fecha_emision' => $certificado->fecha_emision->toDateString(),
                'estado' => $certificado->estado,
            ] : null,
        ]);
    }
}
