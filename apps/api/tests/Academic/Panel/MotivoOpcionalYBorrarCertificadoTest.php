<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/*
 * El motivo de anulación (matrícula y certificado) es opcional, y un certificado anulado se puede borrar
 * definitivamente (decisión del propietario, 14/12/2026).
 */

function moMatricula(string $dni): Matricula
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'MO-1'], ['nombre' => 'Curso', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => 300, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 8, 'estado' => 'activo']);
    $e = Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);

    return Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => now('America/Lima')->toDateString(), 'estado' => 'pendiente', 'monto_pagado' => 0]);
}

function moCertificado(Matricula $m): Certificado
{
    return Certificado::query()->create(['identificador' => (string) Str::uuid(), 'codigo' => 'HG-'.Str::upper(Str::random(8)), 'matricula_id' => $m->id,
        'estudiante_id' => $m->estudiante_id, 'curso_id' => $m->curso_id, 'estado' => 'emitido', 'emitido_en' => now()]);
}

it('anula una matrícula sin motivo', function (): void {
    $admin = $this->usuarioConRol('admin');
    $m = moMatricula('75000001');

    $this->panelComo($admin, 'POST', "academico/matriculas/{$m->id}/anular", [])->assertOk();

    expect($m->fresh()->estado)->toBe('anulada')->and($m->fresh()->motivo_anulacion)->toBeNull();
});

it('anula sin motivo también desde la edición de la matrícula', function (): void {
    $admin = $this->usuarioConRol('admin');
    $m = moMatricula('75000002');

    $this->panelComo($admin, 'PUT', "academico/matriculas/{$m->id}", ['estudiante_id' => $m->estudiante_id, 'curso_id' => $m->curso_id,
        'fecha_matricula' => now('America/Lima')->toDateString(), 'estado' => 'anulada', 'motivo' => ''])->assertOk();

    expect($m->fresh()->estado)->toBe('anulada')->and($m->fresh()->motivo_anulacion)->toBeNull();
});

it('anula un certificado sin motivo y luego permite borrarlo definitivamente', function (): void {
    $admin = $this->usuarioConRol('admin');
    $c = moCertificado(moMatricula('75000003'));

    $this->panelComo($admin, 'POST', "academico/certificados/{$c->identificador}/anular", [])->assertOk();
    expect($c->fresh()->estado->value)->toBe('anulado')->and($c->fresh()->motivo_anulacion)->toBeNull();

    $this->panelComo($admin, 'DELETE', "academico/certificados/{$c->identificador}")
        ->assertOk()->assertJsonPath('message', "El certificado {$c->codigo} se eliminó.");

    $this->assertDatabaseMissing('certificados', ['id' => $c->id]);
    expect(DB::table('audit_logs')->where('action', 'certificado_eliminado')->count())->toBe(1);
});

it('no borra un certificado vigente ni lo permite sin el permiso de anular', function (): void {
    $admin = $this->usuarioConRol('admin');
    $c = moCertificado(moMatricula('75000004'));

    $this->panelComo($admin, 'DELETE', "academico/certificados/{$c->identificador}")->assertStatus(409);
    $this->panelComo($this->usuarioConRol('coordinador'), 'DELETE', "academico/certificados/{$c->identificador}")->assertForbidden();

    $this->assertDatabaseHas('certificados', ['id' => $c->id]);
});
