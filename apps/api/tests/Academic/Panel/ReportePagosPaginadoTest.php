<?php

declare(strict_types=1);

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/*
 * Fase 7 de la auditoría de las secciones académicas (30/11/2026): el reporte de pagos se pagina y totaliza en la base. Debe
 * clasificar y sumar igual que antes, también con importes que en coma flotante no cierran exacto (0.10 + 0.20 = 0.30).
 */

/** @param list<array{0: string, 1: string, 2: string}> $movimientos tipo, estado, monto */
function rpObligacion(int $n, string $total, array $movimientos): void
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'RP-1'], ['nombre' => 'Curso pagos', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 1, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $e = Estudiante::create(['dni' => (string) (75000000 + $n), 'nombres' => 'N', 'apellidos' => 'A', 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-01', 'estado' => 'pendiente']);
    $o = DB::table('obligaciones_pago')->insertGetId(['identificador' => (string) Str::uuid(), 'matricula_id' => $m->id, 'concepto' => 'Matrícula',
        'plan' => 'completo', 'monto_total' => $total, 'moneda' => 'PEN', 'estado' => 'vigente', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('metodos_pago')->insertOrIgnore(['codigo' => 'yape', 'nombre' => 'Yape', 'activo' => true, 'created_at' => now(), 'updated_at' => now()]);
    $metodo = (int) DB::table('metodos_pago')->where('codigo', 'yape')->value('id');
    foreach ($movimientos as [$tipo, $estado, $monto]) {
        DB::table('transacciones_pago')->insert(['identificador' => (string) Str::uuid(), 'obligacion_pago_id' => $o, 'metodo_pago_id' => $metodo,
            'tipo' => $tipo, 'estado' => $estado, 'monto' => $monto, 'fecha_pago' => '2026-11-02', 'created_at' => now(), 'updated_at' => now()]);
    }
}

test('clasifica y totaliza en la base igual que fila por fila, y pagina de 50 en 50', function (): void {
    rpObligacion(1, '0.30', [['pago', 'confirmada', '0.10'], ['pago', 'confirmada', '0.20']]); // pagada
    rpObligacion(2, '100.00', [['pago', 'confirmada', '40.00'], ['pago', 'pendiente', '60.00']]); // parcial
    rpObligacion(3, '80.00', [['pago', 'pendiente', '80.00']]); // pendiente
    for ($i = 4; $i <= 55; $i++) {
        rpObligacion($i, '10.00', []);
    }
    $admin = $this->usuarioConRol('admin');
    $ver = fn (string $q) => $this->panelComo($admin, 'GET', "academico/reportes?tipo=cobranza{$q}")->assertOk()->json();

    $todo = $ver('');
    expect($todo['meta']['total'])->toBe(55)->and($todo['meta']['lotes'])->toBe(2)->and($todo['data'])->toHaveCount(50)
        ->and($todo['resumen'])->toBe(['obligaciones' => 55, 'total_facturado' => '700.30', 'cobrado' => '40.30', 'saldo_pendiente' => '660.00']);
    expect($ver('&lote=2')['data'])->toHaveCount(5);

    expect($ver('&estado=pagada')['resumen']['obligaciones'])->toBe(1)
        ->and($ver('&estado=pagada')['data'][0]['estado'])->toBe('pagada')
        ->and($ver('&estado=parcial')['resumen'])->toBe(['obligaciones' => 1, 'total_facturado' => '100.00', 'cobrado' => '40.00', 'saldo_pendiente' => '60.00'])
        ->and($ver('&estado=pendiente')['resumen']['obligaciones'])->toBe(53)
        ->and($ver('&estado=anulada')['resumen']['obligaciones'])->toBe(0);
    $this->panelComo($admin, 'GET', 'academico/reportes?tipo=cobranza&lote=3')->assertNotFound();
});

test('el reporte de pagos ignora las matrículas eliminadas y las anuladas, y las recupera al restaurar', function (): void {
    rpObligacion(1, '100.00', []);
    rpObligacion(2, '100.00', []);
    rpObligacion(3, '100.00', []);
    [$eliminada, $anulada] = Matricula::query()->orderBy('id')->get()->slice(1)->values()->all();
    $eliminada->delete();
    $anulada->update(['estado' => 'anulada']);
    $admin = $this->usuarioConRol('admin');
    $ver = fn () => $this->panelComo($admin, 'GET', 'academico/reportes?tipo=cobranza')->assertOk()->json();

    expect($ver()['resumen'])->toBe(['obligaciones' => 1, 'total_facturado' => '100.00', 'cobrado' => '0.00', 'saldo_pendiente' => '100.00'])
        ->and($ver()['data'])->toHaveCount(1);

    $eliminada->restore();
    expect($ver()['resumen']['obligaciones'])->toBe(2);
});
