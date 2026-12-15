<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Services\GestionMatriculas;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/*
 * Eliminar un estudiante lo borra de verdad con todo su historial (decisión del propietario, 14/12/2026), y eliminar
 * una matrícula anula su certificado. SQLite en memoria: los triggers del libro de pagos (PostgreSQL) no se miden aquí.
 */

/** Estudiante con una matrícula anulada que conserva obligación, pago reversado, comprobante y certificado. */
function elHistorial(string $dni, int $actor): array
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'EL-1'], ['nombre' => 'Curso', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 300, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $e = Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => now()->toDateString(), 'estado' => 'anulada', 'monto_pagado' => 0]);
    $fechas = ['created_at' => now(), 'updated_at' => now()];

    DB::table('metodos_pago')->insertOrIgnore(['codigo' => 'yape', 'nombre' => 'Yape', 'activo' => true] + $fechas);
    $metodo = (int) DB::table('metodos_pago')->where('codigo', 'yape')->value('id');
    $obligacion = DB::table('obligaciones_pago')->insertGetId(['identificador' => (string) Str::uuid(), 'matricula_id' => $m->id, 'concepto' => 'Matrícula',
        'plan' => 'completo', 'monto_total' => '300.00', 'moneda' => 'PEN', 'estado' => 'anulada'] + $fechas);
    $cuota = DB::table('cuotas_obligacion')->insertGetId(['obligacion_pago_id' => $obligacion, 'numero' => 1, 'monto' => '300.00', 'vence' => now()->toDateString()] + $fechas);

    $base = ['obligacion_pago_id' => $obligacion, 'metodo_pago_id' => $metodo, 'estado' => 'confirmada', 'monto' => '300.00', 'fecha_pago' => now()->toDateString()] + $fechas;
    $pago = (string) Str::uuid();
    $pagoId = DB::table('transacciones_pago')->insertGetId(['identificador' => $pago, 'tipo' => 'pago'] + $base);
    $reversoId = DB::table('transacciones_pago')->insertGetId(['identificador' => (string) Str::uuid(), 'tipo' => 'reverso', 'reversa_de_id' => $pagoId] + $base);
    foreach ([[$pagoId, '300.00'], [$reversoId, '-300.00']] as [$tx, $monto]) {
        DB::table('asignaciones_pago')->insert(['transaccion_pago_id' => $tx, 'cuota_obligacion_id' => $cuota, 'monto' => $monto] + $fechas);
    }

    $ruta = 'comprobantes/'.Str::uuid().'.png';
    Storage::disk('local')->put($ruta, 'bytes');
    DB::table('comprobantes_pago')->insert(['transaccion_pago_id' => $pagoId, 'ruta' => $ruta, 'mime' => 'image/png', 'tamano' => 5, 'sha256' => hash('sha256', 'bytes')] + $fechas);
    DB::table('seguimientos_cobranza')->insert(['identificador' => (string) Str::uuid(), 'obligacion_pago_id' => $obligacion, 'canal' => 'llamada', 'registrado_por' => $actor, 'resultado' => 'contactado', 'nota' => 'x', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('aprobaciones_internas')->insert(['titulo' => 'Anular pago', 'referencia' => 'reverso:'.$pago.':usada'] + $fechas);
    DB::table('notas_estudiante')->insert(['identificador' => (string) Str::uuid(), 'estudiante_id' => $e->id, 'texto' => 'x'] + $fechas);
    $certificado = elCertificado($m, $actor);

    return ['estudiante' => $e, 'matricula' => $m, 'ruta' => $ruta, 'certificado' => $certificado];
}

function elCertificado(Matricula $m, int $actor): Certificado
{
    return Certificado::query()->create(['identificador' => (string) Str::uuid(), 'codigo' => 'HG-'.Str::upper(Str::random(8)), 'matricula_id' => $m->id, 'estudiante_id' => $m->estudiante_id,
        'curso_id' => $m->curso_id, 'estado' => 'emitido', 'emitido_en' => now(), 'emitido_por' => $actor]);
}

it('borra de verdad al estudiante con todo su historial y deja libre su DNI', function (): void {
    Storage::fake('local');
    $admin = $this->usuarioConRol('admin');
    $h = elHistorial('74000001', $admin->id);
    $otro = elHistorial('74000002', $admin->id);

    $this->panelComo($admin, 'DELETE', "academico/estudiantes/{$h['estudiante']->id}")
        ->assertOk()->assertJsonPath('message', 'El estudiante se eliminó correctamente.');

    $this->assertDatabaseMissing('estudiantes', ['id' => $h['estudiante']->id]);
    $this->assertDatabaseMissing('matriculas', ['id' => $h['matricula']->id]);
    $this->assertDatabaseMissing('certificados', ['id' => $h['certificado']->id]);
    Storage::disk('local')->assertMissing($h['ruta']);
    // El historial del otro estudiante queda entero.
    foreach (['obligaciones_pago' => 1, 'cuotas_obligacion' => 1, 'transacciones_pago' => 2, 'asignaciones_pago' => 2, 'comprobantes_pago' => 1,
        'seguimientos_cobranza' => 1, 'aprobaciones_internas' => 1, 'notas_estudiante' => 1, 'certificados' => 1] as $tabla => $filas) {
        expect(DB::table($tabla)->count())->toBe($filas, $tabla);
    }
    Storage::disk('local')->assertExists($otro['ruta']);
    expect(DB::table('audit_logs')->where('action', 'estudiante_eliminado')->value('changes'))->toContain('eliminacion_definitiva');

    Estudiante::create(['dni' => '74000001', 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
});

it('borra definitivamente a un estudiante que ya estaba en «Eliminados»', function (): void {
    Storage::fake('local');
    $admin = $this->usuarioConRol('admin');
    $h = elHistorial('74000003', $admin->id);
    $h['estudiante']->delete();
    $h['matricula']->delete();

    $this->panelComo($admin, 'DELETE', "academico/estudiantes/{$h['estudiante']->id}")->assertOk();

    $this->assertDatabaseMissing('estudiantes', ['id' => $h['estudiante']->id]);
    $this->assertDatabaseMissing('matriculas', ['id' => $h['matricula']->id]);
});

it('anula el certificado al eliminar la matrícula', function (): void {
    $admin = $this->usuarioConRol('admin');
    $e = Estudiante::create(['dni' => '74000004', 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
    $curso = Curso::create(['codigo' => 'EL-2', 'nombre' => 'Curso', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 300, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => now()->toDateString(), 'estado' => 'anulada', 'monto_pagado' => 0]);
    $certificado = elCertificado($m, $admin->id);

    app(GestionMatriculas::class)->eliminar($m, $admin->id, 'Registro de prueba');

    $certificado->refresh();
    expect($certificado->estado->value)->toBe('anulado')
        ->and($certificado->motivo_anulacion)->toBe('La matrícula fue eliminada.')
        ->and($certificado->anulado_por)->toBe($admin->id);
    expect(DB::table('audit_logs')->where('action', 'certificado_anulado')->count())->toBe(1);
});
