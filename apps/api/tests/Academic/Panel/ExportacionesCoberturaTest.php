<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\Reclamacion;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

test('cobertura P1 y P2: curso individual, edición individual, certificados y listados exportan Excel y PDF con permisos y seguridad', function (): void {
    $admin = $this->usuarioConRol('admin');
    $sinPermiso = \App\Models\User::factory()->create(['email' => 'sin-exp@example.invalid']);
    $sinPermiso->givePermissionTo(['panel.academico.acceder']);

    $curso = Curso::create([
        'codigo' => 'COB-01', 'nombre' => 'Curso Cobertura', 'descripcion' => 'Desc', 'categoria' => 'tecnologia',
        'duracion_horas' => 24, 'precio' => '300.00', 'modalidad' => 'virtual', 'horario' => 'Lun 19:00',
        'cupos_maximos' => 10, 'cupos_disponibles' => 9, 'estado' => 'activo',
        'enlace_grupo_whatsapp' => 'https://chat.whatsapp.com/SecretoNoExportar999',
    ]);
    $conv = Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-COB-01', 'curso_id' => $curso->id,
        'modalidad' => 'virtual', 'fecha_inicio' => '2026-11-01', 'fecha_fin' => '2026-12-01',
        'cupos_maximos' => 10, 'cupos_disponibles' => 9, 'estado' => 'en_curso', 'revision' => 1,
    ]);
    $est = Estudiante::create([
        'dni' => '76000001', 'nombres' => '=CMD|CALC', 'apellidos' => 'Paredes', 'email' => 'paredes@example.invalid',
        'telefono' => '987654321', 'estado' => 'activo',
    ]);
    $matricula = Matricula::create([
        'estudiante_id' => $est->id, 'curso_id' => $curso->id, 'convocatoria_id' => $conv->id,
        'fecha_matricula' => '2026-11-15', 'estado' => 'pagada', 'monto_pagado' => '300.00',
    ]);
    Certificado::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'HORUS-2026-COB1',
        'matricula_id' => $matricula->id, 'estudiante_id' => $est->id, 'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id, 'emitido_en' => now(), 'emitido_por' => $admin->id, 'estado' => 'emitido',
    ]);
    Reclamacion::forceCreate([
        'identificador' => (string) Str::uuid(), 'numero' => 'LR-2026-0001',
        'token_envio' => hash('sha256', 'cobertura-test-1'), 'canal' => 'web',
        'tipo' => 'reclamo', 'estado' => 'abierto', 'nombres' => 'Lucia', 'apellidos' => 'Vega',
        'tipo_documento' => 'dni', 'numero_documento' => '76000002', 'email' => 'lucia@example.invalid',
        'telefono' => '912345678', 'domicilio' => 'Cajamarca', 'canal_respuesta' => 'correo', 'es_menor' => false,
        'bien_tipo' => 'servicio', 'bien_descripcion' => 'Curso',
        'detalle' => 'Detalle prueba', 'pedido' => 'Pedido prueba',
        'recibida_at' => now(), 'fecha_limite' => now()->addDays(15)->toDateString(),
        'privacidad_version' => '2026-1', 'informado_at' => now(),
    ]);

    // Sin permiso -> 403 en todas las rutas nuevas
    foreach ([
        "academico/cursos/{$curso->id}/estudiantes/excel",
        "academico/cursos/{$curso->id}/estudiantes/pdf",
        "academico/convocatorias/{$conv->identificador}/matriculados/excel",
        'academico/certificados/exportar',
        'academico/certificados/pdf',
        'academico/cursos/pdf',
        'academico/convocatorias/pdf',
        'academico/estudiantes/pdf',
        'compartido/reclamaciones/pdf',
    ] as $indice => $rutaProtegida) {
        if ($indice > 0 && $indice % 4 === 0) {
            $this->travel(2)->minutes();
        }
        $this->panelComo($sinPermiso, 'POST', $rutaProtegida)->assertForbidden();
    }
    $this->travel(2)->minutes();

    // P1: Curso individual (Excel con neutralización de fórmulas + PDF)
    $cursoXlsx = $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/estudiantes/excel")->assertOk()->assertDownload();
    $ruta = $cursoXlsx->baseResponse->getFile()->getPathname();
    try {
        $hoja = IOFactory::load($ruta)->getActiveSheet();
        expect($hoja->getHighestDataRow())->toBe(7)
            ->and((string) $hoja->getCell('A7')->getValue())->toBe('76000001')
            ->and((string) $hoja->getCell('B7')->getValue())->toContain('=CMD|CALC');
    } finally {
        @unlink($ruta);
    }

    $cursoPdf = $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/estudiantes/pdf")->assertOk();
    expect($cursoPdf->getContent())->toStartWith('%PDF-');

    // P1: Edición individual (Excel de matriculados + Lista aula PDF)
    $edXlsx = $this->panelComo($admin, 'POST', "academico/convocatorias/{$conv->identificador}/matriculados/excel")->assertOk()->assertDownload();
    $rutaEd = $edXlsx->baseResponse->getFile()->getPathname();
    try {
        $hojaEd = IOFactory::load($rutaEd)->getActiveSheet();
        expect($hojaEd->getHighestDataRow())->toBe(7)
            ->and((string) $hojaEd->getCell('A7')->getValue())->toBe('76000001');
    } finally {
        @unlink($rutaEd);
    }

    // P1: Certificados (Excel + PDF)
    $this->travel(2)->minutes();
    $certXlsx = $this->panelComo($admin, 'POST', 'academico/certificados/exportar')->assertOk()->assertDownload();
    $rutaCert = $certXlsx->baseResponse->getFile()->getPathname();
    try {
        $hojaCert = IOFactory::load($rutaCert)->getActiveSheet();
        expect($hojaCert->getHighestDataRow())->toBe(7)
            ->and((string) $hojaCert->getCell('A7')->getValue())->toBe('HORUS-2026-COB1');
    } finally {
        @unlink($rutaCert);
    }

    $certPdf = $this->panelComo($admin, 'POST', 'academico/certificados/pdf')->assertOk();
    expect($certPdf->getContent())->toStartWith('%PDF-');

    // P2: PDFs de listados principales (usando segundo admin para no saturar throttle admin-export)
    $otroAdmin = $this->usuarioConRol('admin');
    foreach ([
        'academico/cursos/pdf',
        'academico/convocatorias/pdf',
        'academico/estudiantes/pdf',
        'compartido/reclamaciones/pdf',
    ] as $rutaPdf) {
        $resp = $this->panelComo($otroAdmin, 'POST', $rutaPdf)->assertOk();
        expect($resp->getContent())->toStartWith('%PDF-');
    }
});
