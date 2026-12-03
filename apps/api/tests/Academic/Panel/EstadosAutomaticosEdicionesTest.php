<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\Curso;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/*
 * Fase 6 de la auditoría de las secciones académicas (30/11/2026): estados automáticos de ediciones y avisos de atención.
 */

beforeEach(function (): void {
    // 01:00 UTC del 01/12 es todavía 30/11 en Lima.
    $this->travelTo(Carbon::parse('2026-12-01 01:00:00', 'UTC'));
});

function eaEdicion(string $estado, string $inicio, string $fin, int $ocupados = 0): Convocatoria
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'EA-1'], ['nombre' => 'Curso estados', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 0, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);

    return Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-EA-'.Str::random(5), 'curso_id' => $curso->id, 'modalidad' => 'virtual',
        'fecha_inicio' => $inicio, 'fecha_fin' => $fin, 'cupos_maximos' => 10, 'cupos_disponibles' => 10 - $ocupados, 'estado' => $estado, 'revision' => 1,
    ]);
}

test('apagado por defecto no cambia nada', function (): void {
    $edicion = eaEdicion('abierta', '2026-11-01', '2026-12-20');

    $this->artisan('horus:ediciones-estados')->assertSuccessful()->expectsOutputToContain('desactivados');

    expect($edicion->fresh()?->estado)->toBe('abierta');
});

test('activado inicia y cierra según el día de Lima, respeta el margen y no toca borradores', function (): void {
    config(['academico.ediciones_estados_auto.activo' => true, 'academico.ediciones_estados_auto.dias_para_cerrar' => 7]);
    $empiezaHoy = eaEdicion('abierta', '2026-11-30', '2026-12-20');
    $empiezaManana = eaEdicion('abierta', '2026-12-01', '2026-12-20');
    $dentroDelMargen = eaEdicion('en_curso', '2026-10-01', '2026-11-24');
    $paraCerrar = eaEdicion('en_curso', '2026-10-01', '2026-11-23');
    $atrasada = eaEdicion('abierta', '2026-09-01', '2026-09-30');
    $borrador = eaEdicion('borrador', '2026-09-01', '2026-09-30');

    $this->artisan('horus:ediciones-estados')->assertSuccessful();

    expect($empiezaHoy->fresh()?->estado)->toBe('en_curso')
        ->and($empiezaManana->fresh()?->estado)->toBe('abierta')
        ->and($dentroDelMargen->fresh()?->estado)->toBe('en_curso')
        ->and($paraCerrar->fresh()?->estado)->toBe('cerrada')
        ->and($atrasada->fresh()?->estado)->toBe('cerrada')
        ->and($borrador->fresh()?->estado)->toBe('borrador')
        ->and($empiezaHoy->fresh()?->revision)->toBe(2);

    $auditoria = AuditLog::query()->where('action', 'convocatoria_estado_cambiado')->firstOrFail();
    expect($auditoria->changes['automatico'])->toBeTrue()->and($auditoria->user_id)->toBeNull();
});

test('la simulación lista los cambios, incluso apagado, sin escribir', function (): void {
    $atrasada = eaEdicion('abierta', '2026-09-01', '2026-09-30');

    $this->artisan('horus:ediciones-estados --simular')->assertSuccessful()->expectsOutputToContain('2 cambio(s) pendientes');

    expect($atrasada->fresh()?->estado)->toBe('abierta')->and(AuditLog::query()->count())->toBe(0);
});

test('el listado avisa y filtra las ediciones que requieren atención', function (): void {
    $vencida = eaEdicion('en_curso', '2026-10-01', '2026-11-29', 3);
    $sinInscritos = eaEdicion('abierta', '2026-12-05', '2026-12-30');
    eaEdicion('abierta', '2026-12-05', '2026-12-30', 2);
    eaEdicion('abierta', '2026-12-20', '2027-01-30');
    eaEdicion('cerrada', '2026-09-01', '2026-09-30');
    $admin = $this->usuarioConRol('admin');

    $datos = $this->panelComo($admin, 'GET', 'academico/convocatorias?atencion=1')->assertOk()->json('data');

    expect(array_column($datos, 'codigo'))->toEqualCanonicalizing([$vencida->codigo, $sinInscritos->codigo]);
    $porCodigo = array_column($datos, 'avisos', 'codigo');
    expect($porCodigo[$vencida->codigo])->toBe(['El periodo terminó y la convocatoria sigue sin cerrar.'])
        ->and($porCodigo[$sinInscritos->codigo])->toBe(['Sin matriculados y empieza en 7 días o menos.']);
});
