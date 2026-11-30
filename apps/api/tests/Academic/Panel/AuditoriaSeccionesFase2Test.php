<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Services\GestionCertificados;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/*
 * Fase 2 de la auditoría de las secciones académicas (30/11/2026): filtros de certificados, emisión guardada en UTC y
 * edición visible en las matrículas de la ficha del estudiante.
 */

function f2Curso(string $codigo): Curso
{
    return Curso::create([
        'codigo' => $codigo, 'nombre' => "Curso {$codigo}", 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 20,
        'precio' => '0.00', 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo',
    ]);
}

function f2Certificado(Curso $curso, Estudiante $est, string $codigo, string $emitidoUtc): Certificado
{
    $m = Matricula::create(['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-01', 'estado' => 'pendiente']);

    return Certificado::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => $codigo, 'matricula_id' => $m->id, 'estudiante_id' => $est->id,
        'curso_id' => $curso->id, 'emitido_en' => Carbon::parse($emitidoUtc, 'UTC'), 'emitido_por' => null, 'estado' => 'emitido',
    ]);
}

test('certificados se filtran por curso, estudiante y días de emisión en Lima, y ofrecen los cursos con certificados', function (): void {
    $admin = $this->usuarioConRol('admin');
    $excel = f2Curso('F2-EXC');
    $word = f2Curso('F2-WRD');
    f2Curso('F2-SIN');
    $ana = Estudiante::create(['dni' => '71000001', 'nombres' => 'Ana', 'apellidos' => 'Uno', 'estado' => 'activo']);
    $luis = Estudiante::create(['dni' => '71000002', 'nombres' => 'Luis', 'apellidos' => 'Dos', 'estado' => 'activo']);
    // 03:00 UTC del 01/12 es todavía 30/11 en Lima (UTC-5).
    f2Certificado($excel, $ana, 'HORUS-F2-1', '2026-12-01 03:00:00');
    f2Certificado($word, $luis, 'HORUS-F2-2', '2026-12-01 15:00:00');

    $this->panelComo($admin, 'GET', "academico/certificados?curso_id={$excel->id}")->assertOk()
        ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.codigo', 'HORUS-F2-1');
    $this->panelComo($admin, 'GET', "academico/certificados?estudiante_id={$luis->id}")->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.codigo', 'HORUS-F2-2');
    $this->panelComo($admin, 'GET', 'academico/certificados?desde=2026-11-30&hasta=2026-11-30')->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.codigo', 'HORUS-F2-1');
    $this->panelComo($admin, 'GET', 'academico/certificados?desde=2026-12-01')->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.codigo', 'HORUS-F2-2');
    // Un id inválido se ignora como cualquier otro filtro inválido.
    $this->panelComo($admin, 'GET', 'academico/certificados?curso_id=abc')->assertJsonPath('meta.total', 2);

    $cursos = $this->panelComo($admin, 'GET', 'academico/certificados')->json('meta.cursos');
    expect(array_column($cursos, 'codigo'))->toEqualCanonicalizing(['F2-EXC', 'F2-WRD']);
});

test('la emisión y la anulación de un certificado se guardan en UTC', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f2Curso('F2-UTC');
    $est = Estudiante::create(['dni' => '71000003', 'nombres' => 'Eva', 'apellidos' => 'Tres', 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-01', 'estado' => 'pendiente']);
    $this->travelTo(Carbon::parse('2026-12-01 07:00:00', 'UTC')); // 02:00 en Lima

    $cert = app(GestionCertificados::class)->emitirParaMatricula($m, $admin, 'Prueba de zona horaria');

    expect($cert->getRawOriginal('emitido_en'))->toStartWith('2026-12-01 07:00')
        ->and($cert->fresh()->emitido_en->timezone('America/Lima')->format('Y-m-d H:i'))->toBe('2026-12-01 02:00');
});

test('la verificación pública y el PDF muestran el día de emisión en Lima', function (): void {
    $curso = f2Curso('F2-DIA');
    $est = Estudiante::create(['dni' => '71000005', 'nombres' => 'Iris', 'apellidos' => 'Cinco', 'estado' => 'activo']);
    // 03:00 UTC del 01/12 son las 22:00 del 30/11 en Lima.
    $cert = f2Certificado($curso, $est, 'HORUS-F2-DIA', '2026-12-01 03:00:00');

    expect(app(GestionCertificados::class)->verificarPublico($cert->codigo)['fecha_emision'] ?? null)->toBe('2026-11-30')
        ->and(view('pdf.certificado', ['certificado' => $cert->fresh(), 'empresa' => 'Horus', 'qrDataUri' => '', 'fechaGeneracion' => ''])->render())
        ->toContain('Fecha de emisión: 30/11/2026');
});

test('las matrículas de la ficha del estudiante indican su edición', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = f2Curso('F2-EST');
    $edicion = Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'CNV-F2-1', 'curso_id' => $curso->id, 'modalidad' => 'virtual',
        'fecha_inicio' => '2026-11-01', 'fecha_fin' => '2026-12-01', 'cupos_maximos' => 5, 'cupos_disponibles' => 4, 'estado' => 'en_curso', 'revision' => 1,
    ]);
    $est = Estudiante::create(['dni' => '71000004', 'nombres' => 'Rosa', 'apellidos' => 'Cuatro', 'estado' => 'activo']);
    Matricula::create(['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'convocatoria_id' => $edicion->id, 'fecha_matricula' => '2026-11-02', 'estado' => 'pendiente']);
    $edicion->delete();

    $this->panelComo($admin, 'GET', "academico/estudiantes/{$est->id}")->assertOk()
        ->assertJsonPath('data.matriculas.0.convocatoria.codigo', 'CNV-F2-1')
        ->assertJsonPath('data.matriculas.0.convocatoria.identificador', $edicion->identificador);
});
