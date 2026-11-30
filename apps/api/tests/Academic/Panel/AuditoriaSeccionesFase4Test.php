<?php

declare(strict_types=1);

use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/*
 * Fase 4 de la auditoría de las secciones académicas (30/11/2026): los importes pagados solo salen con `pagos.ver` y el
 * enlace de encuesta (que escribe un registro) exige `matriculas.editar`.
 */

function f4Matricula(): Matricula
{
    $curso = Curso::create([
        'codigo' => 'F4-'.Str::random(4), 'nombre' => 'Curso F4', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => '500.00', 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 9, 'estado' => 'activo',
    ]);
    $estudiante = Estudiante::create(['dni' => '71400001', 'nombres' => 'Rosa', 'apellidos' => 'Cuatro', 'estado' => 'activo']);

    return Matricula::forceCreate([
        'estudiante_id' => $estudiante->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-01', 'estado' => 'pagada', 'monto_pagado' => '437.00',
    ]);
}

test('sin pagos.ver el reporte de matrículas no entrega importes y lo declara', function (): void {
    f4Matricula();
    $usuario = $this->usuarioConRol('secretaria');

    $this->panelComo($usuario, 'GET', 'academico/reportes')->assertOk()
        ->assertJsonPath('meta.montos', true)->assertJsonPath('data.0.monto_pagado', '437.00');

    Role::findByName('secretaria', 'web')->revokePermissionTo('pagos.ver');
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    $respuesta = $this->panelComo($usuario->fresh(), 'GET', 'academico/reportes')->assertOk()
        ->assertJsonPath('meta.montos', false)->assertJsonPath('data.0.monto_pagado', null)
        ->assertJsonMissingPath('resumen.ingresos');
    expect($respuesta->getContent())->not->toContain('437');
});

test('generar el enlace de encuesta exige matriculas.editar', function (): void {
    $matricula = f4Matricula();
    $usuario = $this->usuarioConRol('secretaria');
    Role::findByName('secretaria', 'web')->revokePermissionTo('matriculas.editar');
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    $this->panelComo($usuario->fresh(), 'POST', "academico/matriculas/{$matricula->id}/encuesta")->assertForbidden();
});

test('el Excel de matrículas no incluye importes ni totales sin pagos.ver', function (): void {
    f4Matricula();
    $usuario = $this->usuarioConRol('admin');
    Role::findByName('admin', 'web')->revokePermissionTo('pagos.ver');
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    $respuesta = $this->panelComo($usuario->fresh(), 'POST', 'academico/matriculas/exportar')->assertOk();
    $hoja = IOFactory::load($respuesta->baseResponse->getFile()->getPathname())->getActiveSheet();
    $texto = json_encode($hoja->toArray(), JSON_THROW_ON_ERROR);

    expect($texto)->not->toContain('437')->not->toContain('TOTAL GENERAL')->not->toContain('Total pagado');
});

test('el listado y el detalle de matrículas no entregan lo pagado ni el saldo sin pagos.ver', function (): void {
    $matricula = f4Matricula();
    $obligacion = DB::table('obligaciones_pago')->insertGetId(['identificador' => (string) Str::uuid(), 'matricula_id' => $matricula->id,
        'concepto' => 'Matrícula', 'plan' => 'completo', 'monto_total' => '913.00', 'moneda' => 'PEN', 'estado' => 'vigente', 'created_at' => now(), 'updated_at' => now()]);
    $usuario = $this->usuarioConRol('secretaria');

    $this->panelComo($usuario, 'GET', 'academico/matriculas')->assertOk()
        ->assertJsonPath('data.0.monto_pagado', '437.00')->assertJsonPath('data.0.saldo_cobro', '913.00');

    Role::findByName('secretaria', 'web')->revokePermissionTo('pagos.ver');
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $usuario = $usuario->fresh();

    $this->panelComo($usuario, 'GET', 'academico/matriculas')->assertOk()
        ->assertJsonPath('data.0.monto_pagado', null)->assertJsonPath('data.0.saldo_cobro', null)
        ->assertJsonPath('data.0.estado_cobro', 'pendiente');
    $this->panelComo($usuario, 'GET', "academico/matriculas/{$matricula->id}")->assertOk()
        ->assertJsonPath('data.monto_pagado', null)->assertJsonPath('data.saldo_cobro', null);
    expect($obligacion)->toBeInt();
});

test('las listas del curso y de la edición y el historial exigen su propio permiso, distinto del Excel de matrículas', function (): void {
    $matricula = f4Matricula();
    $edicion = Convocatoria::forceCreate(['identificador' => (string) Str::uuid(), 'codigo' => 'CNV-F4-1', 'curso_id' => $matricula->curso_id,
        'modalidad' => 'virtual', 'fecha_inicio' => '2026-11-10', 'fecha_fin' => '2026-12-10', 'cupos_maximos' => 10, 'cupos_disponibles' => 9, 'estado' => 'abierta', 'revision' => 1]);
    $rutas = [
        "academico/cursos/{$matricula->curso_id}/estudiantes/excel",
        "academico/cursos/{$matricula->curso_id}/estudiantes/pdf",
        "academico/convocatorias/{$edicion->identificador}/matriculados/excel",
        "academico/convocatorias/{$edicion->identificador}/lista-aula/pdf",
        "academico/estudiantes/{$matricula->estudiante_id}/historial/pdf",
    ];
    // La secretaría puede ver matrículas, pero no descargar listas con datos personales.
    $secretaria = $this->usuarioConRol('secretaria');
    foreach ($rutas as $ruta) {
        $this->panelComo($secretaria, 'POST', $ruta)->assertForbidden();
    }

    // El permiso del Excel de matrículas no abre las listas.
    Role::findByName('secretaria', 'web')->givePermissionTo('matriculas.exportar');
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $secretaria = $secretaria->fresh();
    $this->travel(2)->minutes();
    foreach ($rutas as $ruta) {
        $this->panelComo($secretaria, 'POST', $ruta)->assertForbidden();
    }

    Role::findByName('secretaria', 'web')->revokePermissionTo('matriculas.exportar');
    Role::findByName('secretaria', 'web')->givePermissionTo('matriculas.exportar-listas');
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $this->travel(2)->minutes(); // el cupo de exportaciones es de 6 por minuto
    $secretaria = $secretaria->fresh();
    foreach ($rutas as $ruta) {
        $this->panelComo($secretaria, 'POST', $ruta)->assertOk();
    }
    // Y el de las listas no abre el Excel de todas las matrículas.
    $this->panelComo($secretaria, 'POST', 'academico/matriculas/exportar')->assertForbidden();
});

test('la migración crea el permiso de las listas y solo lo concede a admin, sin resincronizar roles', function (): void {
    $this->usuarioConRol('admin');
    Permission::query()->where('name', 'matriculas.exportar-listas')->get()->each->delete();
    Role::findByName('secretaria', 'web')->givePermissionTo('reportes.exportar.pdf'); // concedido a mano
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    $migracion = require database_path('migrations/2026_11_30_000108_add_matriculas_exportar_listas_permission.php');
    $migracion->up();
    $migracion->up(); // es idempotente

    expect(Role::findByName('admin', 'web')->hasPermissionTo('matriculas.exportar-listas'))->toBeTrue()
        ->and(Role::findByName('coordinador', 'web')->hasPermissionTo('matriculas.exportar-listas'))->toBeFalse()
        ->and(Role::findByName('secretaria', 'web')->hasPermissionTo('matriculas.exportar-listas'))->toBeFalse()
        ->and(Role::findByName('secretaria', 'web')->hasPermissionTo('reportes.exportar.pdf'))->toBeTrue();

    $migracion->down();
    expect(Permission::query()->where('name', 'matriculas.exportar-listas')->exists())->toBeFalse();
});
