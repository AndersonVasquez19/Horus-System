<?php

declare(strict_types=1);

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Facades\View;

/*
 * Informe de evaluación del 20/12/2026, falla 7: la constancia y el recibo de una matrícula eliminada o anulada se generaban
 * como si estuviera vigente. Se siguen generando (historial), pero con la franja «… · DOCUMENTO SIN VALIDEZ».
 */

function psvMatricula(string $dni, string $estado = 'pendiente'): Matricula
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'PSV-1'], ['nombre' => 'Curso', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 300, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 8, 'estado' => 'activo']);
    $e = Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);

    return Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => now('America/Lima')->toDateString(), 'estado' => $estado, 'monto_pagado' => 0]);
}

function psvFranja(?Matricula $m): string
{
    return trim(preg_replace('/\s+/', ' ', strip_tags(view('pdf.aviso-sin-validez', ['matricula' => $m])->render())) ?? '');
}

it('la franja distingue matrícula vigente, anulada y eliminada', function (): void {
    $vigente = psvMatricula('76100001');
    $anulada = psvMatricula('76100002', 'anulada');
    $eliminada = psvMatricula('76100003');
    $eliminada->delete();

    expect(psvFranja($vigente))->toBe('')
        ->and(psvFranja(null))->toBe('')
        ->and(psvFranja($anulada))->toBe('MATRÍCULA ANULADA · DOCUMENTO SIN VALIDEZ')
        ->and(psvFranja(Matricula::withTrashed()->findOrFail($eliminada->id)))->toBe('MATRÍCULA ELIMINADA · DOCUMENTO SIN VALIDEZ');
});

it('la constancia de una matrícula eliminada se sigue generando e incluye la franja', function (): void {
    $admin = $this->usuarioConRol('admin');
    $m = psvMatricula('76100004');
    $m->delete();

    $recibida = null;
    View::composer('pdf.aviso-sin-validez', function ($vista) use (&$recibida): void {
        $recibida = $vista->getData()['matricula'] ?? null;
    });

    $this->panelComo($admin, 'GET', "academico/matriculas/{$m->id}/constancia")->assertOk()->assertHeader('Content-Type', 'application/pdf');
    expect($recibida)->toBeInstanceOf(Matricula::class)->and($recibida->trashed())->toBeTrue();
});
