<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/*
 * Fase 6 de la auditoría de las secciones académicas (30/11/2026): reportes con rango de fechas y edición, y reportes de
 * ediciones, certificados y estudiantes sin matrícula.
 */

/** @return array{curso: Curso, edicion: Convocatoria, matriculado: Estudiante, libre: Estudiante, matricula: Matricula} */
function rtDatos(): array
{
    $curso = Curso::create(['codigo' => 'RT-1', 'nombre' => 'Curso reportes', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => '300.00', 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $edicion = Convocatoria::forceCreate(['identificador' => (string) Str::uuid(), 'codigo' => 'CNV-RT-1', 'curso_id' => $curso->id, 'modalidad' => 'virtual',
        'fecha_inicio' => '2026-11-10', 'fecha_fin' => '2026-12-10', 'cupos_maximos' => 4, 'cupos_disponibles' => 3, 'estado' => 'abierta', 'revision' => 1]);
    $matriculado = Estudiante::create(['dni' => '73000001', 'nombres' => 'Con', 'apellidos' => 'Matricula', 'estado' => 'activo']);
    $libre = Estudiante::create(['dni' => '73000002', 'nombres' => 'Sin', 'apellidos' => 'Matricula', 'telefono' => '987654321', 'estado' => 'activo']);
    Estudiante::create(['dni' => '73000003', 'nombres' => 'Inactivo', 'apellidos' => 'Fuera', 'estado' => 'inactivo']);
    $matricula = Matricula::create(['estudiante_id' => $matriculado->id, 'curso_id' => $curso->id, 'convocatoria_id' => $edicion->id, 'fecha_matricula' => '2026-11-05', 'estado' => 'pendiente']);
    Matricula::create(['estudiante_id' => $libre->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-10-01', 'estado' => 'anulada']);

    return compact('curso', 'edicion', 'matriculado', 'libre', 'matricula');
}

test('el reporte de matrículas se filtra por fechas y edición', function (): void {
    $d = rtDatos();
    $admin = $this->usuarioConRol('admin');

    $this->panelComo($admin, 'GET', 'academico/reportes')->assertJsonPath('meta.total', 2)->assertJsonPath('meta.convocatorias.0.codigo', 'CNV-RT-1');
    $this->panelComo($admin, 'GET', 'academico/reportes?desde=2026-11-01&hasta=2026-11-05')->assertJsonPath('meta.total', 1);
    $this->panelComo($admin, 'GET', "academico/reportes?convocatoria={$d['edicion']->identificador}")->assertJsonPath('meta.total', 1);
    $this->panelComo($admin, 'GET', 'academico/reportes?desde=2026-11-05&hasta=2026-11-01')->assertStatus(422)->assertJsonValidationErrors('hasta');
});

test('ediciones muestra ocupación y recaudado solo con pagos.ver', function (): void {
    rtDatos();
    $admin = $this->usuarioConRol('admin');

    $r = $this->panelComo($admin, 'GET', 'academico/reportes?tipo=ediciones')->assertOk()->json();
    expect(array_column($r['columnas'], 'titulo'))->toContain('Recaudado')
        ->and($r['data'][0]['celdas'])->toBe(['CNV-RT-1', 'Curso reportes', 'abierta', '2026-11-10', '2026-12-10', 4, 1, 25, '0.00'])
        ->and(array_column($r['resumen'], 'valor', 'etiqueta')['Ocupación'])->toBe('25 %');

    Role::findByName('admin', 'web')->revokePermissionTo('pagos.ver');
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $sin = $this->panelComo($admin->fresh(), 'GET', 'academico/reportes?tipo=ediciones')->assertOk()->json();
    expect(array_column($sin['columnas'], 'titulo'))->not->toContain('Recaudado')
        ->and($sin['data'][0]['celdas'])->toHaveCount(8)
        ->and($sin['meta']['tipos'])->not->toContain('cobranza');
});

test('las convocatorias canceladas y en borrador no suman cupos ni ocupación', function (): void {
    $d = rtDatos();
    foreach (['cancelada', 'borrador'] as $i => $estado) {
        Convocatoria::forceCreate(['identificador' => (string) Str::uuid(), 'codigo' => "CNV-RT-X{$i}", 'curso_id' => $d['curso']->id, 'modalidad' => 'virtual',
            'fecha_inicio' => '2026-11-10', 'fecha_fin' => '2026-12-10', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => $estado, 'revision' => 1]);
    }

    $r = $this->panelComo($this->usuarioConRol('admin'), 'GET', 'academico/reportes?tipo=ediciones')->assertOk()->json();
    $resumen = array_column($r['resumen'], 'valor', 'etiqueta');

    expect($resumen['Convocatorias'])->toBe('3')->and($resumen['Cupos ofertados'])->toBe('4')->and($resumen['Ocupación'])->toBe('25 %');
});

test('certificados se filtran por día de emisión en Lima y por estado', function (): void {
    $d = rtDatos();
    Certificado::forceCreate(['identificador' => (string) Str::uuid(), 'codigo' => 'HORUS-RT-1', 'matricula_id' => $d['matricula']->id,
        'estudiante_id' => $d['matriculado']->id, 'curso_id' => $d['curso']->id, 'convocatoria_id' => $d['edicion']->id,
        'emitido_en' => Carbon::parse('2026-12-01 03:00:00', 'UTC'), 'estado' => 'emitido']);
    $admin = $this->usuarioConRol('admin');

    $r = $this->panelComo($admin, 'GET', 'academico/reportes?tipo=certificados&desde=2026-11-30&hasta=2026-11-30')->assertOk()->json();
    expect($r['meta']['total'])->toBe(1)->and($r['data'][0]['celdas'][5])->toBe('2026-11-30');
    $this->panelComo($admin, 'GET', 'academico/reportes?tipo=certificados&desde=2026-12-01')->assertJsonPath('meta.total', 0);
    $this->panelComo($admin, 'GET', 'academico/reportes?tipo=certificados&estado=anulado')->assertJsonPath('meta.total', 0);
    $this->panelComo($admin, 'GET', 'academico/reportes?tipo=certificados&estado=pagada')->assertStatus(422);
});

test('estudiantes sin matrícula incluye a quien solo tiene anuladas y excluye inactivos', function (): void {
    rtDatos();

    $r = $this->panelComo($this->usuarioConRol('admin'), 'GET', 'academico/reportes?tipo=estudiantes_sin_matricula')->assertOk()->json();

    expect($r['meta']['total'])->toBe(1)->and($r['data'][0]['celdas'][0])->toBe('73000002');
});

test('cada reporte nuevo exige el permiso de su módulo', function (): void {
    $usuario = $this->usuarioConRol('secretaria');
    Role::findByName('secretaria', 'web')->revokePermissionTo(['convocatorias.ver', 'certificados.ver', 'estudiantes.ver']);
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    foreach (['ediciones', 'certificados', 'estudiantes_sin_matricula'] as $tipo) {
        $this->panelComo($usuario->fresh(), 'GET', "academico/reportes?tipo={$tipo}")->assertForbidden();
    }
});

test('los reportes nuevos se exportan a Excel y PDF y se auditan', function (string $tipo): void {
    rtDatos();
    $admin = $this->usuarioConRol('admin');

    $excel = $this->panelComo($admin, 'POST', "academico/reportes/exportar/excel?tipo={$tipo}")->assertOk()->assertDownload();
    $hoja = IOFactory::load($excel->baseResponse->getFile()->getPathname())->getActiveSheet();
    expect($hoja->getHighestDataRow())->toBeGreaterThanOrEqual(6);

    $pdf = $this->panelComo($admin, 'POST', "academico/reportes/exportar/pdf?tipo={$tipo}")->assertOk()->assertDownload();
    expect((string) file_get_contents($pdf->baseResponse->getFile()->getPathname()))->toStartWith('%PDF-')
        ->and(AuditLog::query()->whereIn('action', ['report_excel_exported', 'report_pdf_exported'])->count())->toBe(2);
})->with(['ediciones', 'certificados', 'estudiantes_sin_matricula']);
