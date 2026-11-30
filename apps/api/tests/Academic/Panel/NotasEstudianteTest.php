<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\NotaEstudiante;
use App\Models\SeguimientoCobranza;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/*
 * Notas internas de seguimiento del estudiante. La vista 360° (línea de tiempo) se retiró el 30/11/2026; las notas y los
 * contactos de cobranza históricos se conservan.
 */

/** @return array{estudiante: Estudiante, matricula: Matricula} */
function notasEscEscenario(): array
{
    $curso = Curso::create(['codigo' => 'S360-1', 'nombre' => 'Curso 360', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 300, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $c = new Convocatoria(['nombre' => null, 'modalidad' => 'virtual', 'fecha_inicio' => now()->subDays(20)->toDateString(),
        'fecha_fin' => now()->addDays(20)->toDateString(), 'cupos_maximos' => 10]);
    $c->identificador = (string) Str::uuid();
    $c->codigo = 'CNV-2026-'.random_int(1000, 9999);
    $c->curso_id = $curso->id;
    $c->estado = 'en_curso';
    $c->cupos_disponibles = 10;
    $c->revision = 1;
    $c->save();
    $e = Estudiante::create(['dni' => '78000001', 'nombres' => 'Lola', 'apellidos' => 'Tiempo', 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'convocatoria_id' => $c->id, 'fecha_matricula' => now()->subDays(15)->toDateString(),
        'estado' => 'pendiente', 'monto_pagado' => 0]);

    $o = DB::table('obligaciones_pago')->insertGetId(['identificador' => (string) Str::uuid(), 'matricula_id' => $m->id, 'concepto' => 'Matrícula',
        'plan' => 'completo', 'monto_total' => '300.00', 'moneda' => 'PEN', 'estado' => 'vigente', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('metodos_pago')->insertOrIgnore(['codigo' => 'yape', 'nombre' => 'Yape', 'activo' => true, 'created_at' => now(), 'updated_at' => now()]);
    DB::table('transacciones_pago')->insert(['identificador' => (string) Str::uuid(), 'obligacion_pago_id' => $o,
        'metodo_pago_id' => (int) DB::table('metodos_pago')->where('codigo', 'yape')->value('id'), 'tipo' => 'pago', 'estado' => 'confirmada', 'monto' => '100.00',
        'fecha_pago' => now('America/Lima')->subDays(10)->toDateString(), 'created_at' => now(), 'updated_at' => now()]);
    DB::table('seguimientos_cobranza')->insert(['identificador' => (string) Str::uuid(), 'obligacion_pago_id' => $o, 'canal' => 'llamada', 'resultado' => 'contactado',
        'created_at' => now()->subDays(2), 'updated_at' => now()]);

    return ['estudiante' => $e, 'matricula' => $m];
}

it('agrega notas internas, las muestra en la línea de tiempo y audita sin el texto', function (): void {
    $e = notasEscEscenario()['estudiante'];
    $u = $this->usuarioConRol('secretaria');

    $nota = $this->panelComo($u, 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => 'Pidió cambiar de turno por trabajo'])->assertCreated()->json('data');
    expect($nota['autor'])->toBe($u->name);

    $this->panelComo($u, 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => 'Segunda nota'])->assertCreated();
    $r = $this->panelComo($u, 'GET', "academico/estudiantes/{$e->id}/notas")->assertOk();
    $r->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.texto', 'Segunda nota')
        ->assertJsonPath('data.1.texto', 'Pidió cambiar de turno por trabajo')->assertJsonPath('data.1.autor', $u->name);
    expect(array_keys($r->json('data.0')))->toBe(['identificador', 'texto', 'creado', 'autor']);

    $auditoria = AuditLog::query()->where('action', 'nota_estudiante_agregada')->firstOrFail();
    expect(json_encode($auditoria->changes))->not->toContain('turno');
});

it('valida la nota y no admite etiquetas HTML', function (): void {
    $e = notasEscEscenario()['estudiante'];
    $u = $this->usuarioConRol('coordinador');

    $this->panelComo($u, 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => 'ab'])->assertStatus(422);
    $this->panelComo($u, 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => '<b>hola</b> mundo'])->assertStatus(422);
    $this->panelComo($u, 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => str_repeat('a', 501)])->assertStatus(422);
    $this->panelComo($u, 'POST', 'academico/estudiantes/999999/notas', ['texto' => 'valida'])->assertNotFound();
    expect(NotaEstudiante::query()->count())->toBe(0);
});

it('un contacto de cobro histórico no se modifica ni se borra', function (): void {
    notasEscEscenario();
    $s = SeguimientoCobranza::query()->firstOrFail();

    $s->nota = 'cambiada';
    expect(fn () => $s->save())->toThrow(LogicException::class)->and(fn () => $s->delete())->toThrow(LogicException::class);
});

it('una nota no se modifica ni se borra', function (): void {
    $e = notasEscEscenario()['estudiante'];
    $this->panelComo($this->usuarioConRol('admin'), 'POST', "academico/estudiantes/{$e->id}/notas", ['texto' => 'Nota fija'])->assertCreated();
    $n = NotaEstudiante::query()->firstOrFail();

    $n->texto = 'cambiada';
    expect(fn () => $n->save())->toThrow(LogicException::class)->and(fn () => $n->delete())->toThrow(LogicException::class);
});

it('la línea de tiempo 360° ya no existe y las notas exigen permiso de estudiantes', function (): void {
    $e = notasEscEscenario()['estudiante'];

    $this->panelComo($this->usuarioConRol('admin'), 'GET', "academico/estudiantes/{$e->id}/360")->assertNotFound();
    $this->panelComo($this->usuarioConRol('admin'), 'GET', 'academico/estudiantes/999999/notas')->assertNotFound();

    $secretaria = $this->usuarioConRol('secretaria');
    Role::findByName('secretaria', 'web')->revokePermissionTo(['estudiantes.ver']);
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $this->panelComo($secretaria->fresh(), 'GET', "academico/estudiantes/{$e->id}/notas")->assertForbidden();
});
