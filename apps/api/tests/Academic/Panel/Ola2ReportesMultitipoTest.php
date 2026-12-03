<?php

declare(strict_types=1);

use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\MetodoPago;
use App\Models\ObligacionPago;
use App\Models\TransaccionPago;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

test('reportes soporta el de pagos (cobranza), permisos de origen y pdf completo; los retirados se rechazan', function (): void {
    $admin = $this->usuarioConRol('admin');
    $secretaria = $this->usuarioConRol('secretaria');

    $curso = Curso::create([
        'codigo' => 'REP-1', 'nombre' => 'Curso Reportes', 'descripcion' => 'Desc', 'categoria' => 'tecnologia',
        'duracion_horas' => 20, 'precio' => '250.00', 'modalidad' => 'virtual', 'horario' => 'Lun 19:00',
        'cupos_maximos' => 10, 'cupos_disponibles' => 8, 'estado' => 'activo',
    ]);
    $conv = Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-REP-01', 'curso_id' => $curso->id,
        'modalidad' => 'virtual', 'fecha_inicio' => '2026-11-01', 'fecha_fin' => '2026-12-01',
        'cupos_maximos' => 10, 'cupos_disponibles' => 9, 'estado' => 'en_curso', 'revision' => 1,
    ]);
    $est = Estudiante::create([
        'dni' => '73000001', 'nombres' => 'Mateo', 'apellidos' => 'Quispe', 'estado' => 'activo',
    ]);
    $m = Matricula::create([
        'estudiante_id' => $est->id, 'curso_id' => $curso->id, 'convocatoria_id' => $conv->id,
        'fecha_matricula' => '2026-11-10', 'estado' => 'pagada', 'monto_pagado' => '250.00',
    ]);

    $metodo = MetodoPago::firstOrCreate(['codigo' => 'yape'], ['nombre' => 'Yape', 'activo' => true]);
    $ob = ObligacionPago::create([
        'identificador' => (string) Str::uuid(), 'matricula_id' => $m->id, 'concepto' => 'Matrícula',
        'plan' => 'completo', 'monto_total' => '250.00', 'estado' => 'vigente',
    ]);
    TransaccionPago::create([
        'identificador' => (string) Str::uuid(), 'obligacion_pago_id' => $ob->id, 'tipo' => 'pago',
        'metodo_pago_id' => $metodo->id, 'monto' => '250.00', 'fecha_pago' => '2026-11-10', 'estado' => 'confirmada',
    ]);

    // Secretaría tiene pagos.ver desde el 20/11/2026 (sube comprobantes) -> ve la cobranza; sin ese permiso sería 403.
    $this->panelComo($secretaria, 'GET', 'academico/reportes?tipo=cobranza')->assertOk();
    $sinPagos = \App\Models\User::factory()->create(['email' => 'sin-pagos@example.invalid']);
    $sinPagos->givePermissionTo(['panel.academico.acceder', 'reportes.ver']);
    $this->panelComo($sinPagos, 'GET', 'academico/reportes?tipo=cobranza')->assertForbidden();

    $this->panelComo($admin, 'GET', 'academico/reportes?tipo=cobranza')
        ->assertOk()
        ->assertJsonPath('tipo', 'cobranza')
        ->assertJsonPath('resumen.obligaciones', 1)
        ->assertJsonPath('resumen.cobrado', '250.00');

    foreach (['asistencia', 'calificaciones'] as $retirado) {
        $this->panelComo($admin, 'GET', 'academico/reportes?tipo='.$retirado)->assertUnprocessable()->assertJsonValidationErrors('tipo');
    }

    // Exportación Excel por tipo secundario (Pagos)
    $xlsx = $this->panelComo($admin, 'POST', 'academico/reportes/exportar/excel?tipo=cobranza')
        ->assertOk()
        ->assertDownload();
    expect((string) $xlsx->headers->get('content-disposition'))->toContain('reporte-pagos-');
    $rutaXlsx = $xlsx->baseResponse->getFile()->getPathname();
    try {
        $hoja = IOFactory::load($rutaXlsx)->getActiveSheet();
        expect($hoja->getHighestDataRow())->toBe(8)
            ->and($hoja->rangeToArray('A6:I6')[0])->toBe(['Matrícula', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Total', 'Cobrado', 'Saldo', 'Estado'])
            ->and($hoja->getCell('A7')->getValue())->toBe($m->id)
            ->and($hoja->getCell('B7')->getValue())->toBe('73000001')
            ->and($hoja->getCell('E7')->getValue())->toBe('CNV-REP-01')
            ->and($hoja->getCell('F7')->getDataType())->toBe(\PhpOffice\PhpSpreadsheet\Cell\DataType::TYPE_NUMERIC)
            ->and((float) $hoja->getCell('F7')->getValue())->toBe(250.0)
            ->and($hoja->getStyle('F7')->getNumberFormat()->getFormatCode())->toBe('"S/" #,##0.00')
            ->and($hoja->getCell('A8')->getValue())->toBe('TOTAL GENERAL')
            ->and($hoja->getCell('F8')->getValue())->toBe('=SUBTOTAL(9,F7:F7)');
    } finally {
        @unlink($rutaXlsx);
    }

    // Exportación PDF completo para matrículas y pagos
    $pdfCompleto = $this->panelComo($admin, 'POST', 'academico/reportes/exportar/pdf?completo=1')
        ->assertOk()
        ->assertDownload();
    $rutaPdf = $pdfCompleto->baseResponse->getFile()->getPathname();
    try {
        expect((string) file_get_contents($rutaPdf))->toStartWith('%PDF-');
    } finally {
        @unlink($rutaPdf);
    }

    $pdfPagos = $this->panelComo($admin, 'POST', 'academico/reportes/exportar/pdf?tipo=cobranza')
        ->assertOk()
        ->assertDownload();
    expect((string) $pdfPagos->headers->get('content-disposition'))->toContain('reporte-pagos-');
    $rutaPdfPagos = $pdfPagos->baseResponse->getFile()->getPathname();
    try {
        expect((string) file_get_contents($rutaPdfPagos))->toStartWith('%PDF-');
    } finally {
        @unlink($rutaPdfPagos);
    }
});
