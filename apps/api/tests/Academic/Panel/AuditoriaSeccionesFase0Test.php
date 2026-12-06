<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PhpOffice\PhpSpreadsheet\IOFactory;

/*
 * Regresiones de la Fase 0 de la auditoría de las secciones académicas (30/11/2026).
 */

function cursoFase0(string $codigo, array $atributos = []): Curso
{
    return Curso::create([
        'codigo' => $codigo, 'nombre' => "Curso {$codigo}", 'descripcion' => 'Desc', 'categoria' => 'tecnologia',
        'duracion_horas' => 24, 'precio' => '300.00', 'modalidad' => 'virtual', 'horario' => 'Lun 19:00',
        'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo', ...$atributos,
    ]);
}

function edicionFase0(Curso $curso, string $codigo, int $maximo = 10): Convocatoria
{
    return Convocatoria::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => $codigo, 'curso_id' => $curso->id,
        'modalidad' => 'virtual', 'fecha_inicio' => '2026-11-01', 'fecha_fin' => '2026-12-01',
        'cupos_maximos' => $maximo, 'cupos_disponibles' => $maximo, 'estado' => 'en_curso', 'revision' => 1,
    ]);
}

function estudianteFase0(int $n): Estudiante
{
    return Estudiante::create([
        'dni' => (string) (70000000 + $n), 'nombres' => 'Ana', 'apellidos' => "Prueba {$n}", 'estado' => 'activo',
    ]);
}

/** @return list<list<string>> filas de datos (desde la fila 7, bajo la cabecera de la fila 6) */
function filasXlsx(TestResponse $respuesta): array
{
    $ruta = $respuesta->baseResponse->getFile()->getPathname();
    try {
        $hoja = IOFactory::load($ruta)->getActiveSheet();
        $filas = [];
        for ($fila = 7; $fila <= $hoja->getHighestDataRow(); $fila++) {
            $filas[] = array_map(static fn ($v): string => (string) $v, $hoja->rangeToArray("A{$fila}:{$hoja->getHighestDataColumn()}{$fila}")[0]);
        }

        return $filas;
    } finally {
        @unlink($ruta);
    }
}

test('A3: un curso con muchas matrículas en ediciones se puede editar y su contador heredado no cambia', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = cursoFase0('A3-CUR', ['cupos_maximos' => 5, 'cupos_disponibles' => 4]);
    $ediciones = [edicionFase0($curso, 'CNV-A3-1'), edicionFase0($curso, 'CNV-A3-2')];

    // 12 matrículas en ediciones (no ocupan cupo del curso) y 1 directa al curso.
    for ($i = 1; $i <= 12; $i++) {
        Matricula::create([
            'estudiante_id' => estudianteFase0($i)->id, 'curso_id' => $curso->id, 'convocatoria_id' => $ediciones[$i % 2]->id,
            'fecha_matricula' => '2026-11-10', 'estado' => 'pendiente',
        ]);
    }
    Matricula::create(['estudiante_id' => estudianteFase0(99)->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-10', 'estado' => 'pendiente']);

    $datos = [
        'codigo' => 'A3-CUR', 'nombre' => 'Curso editado', 'descripcion' => 'Descripción del curso editado', 'categoria' => 'tecnologia',
        'duracion_horas' => 24, 'precio' => '300.00', 'modalidad' => 'virtual', 'horario' => 'Lun 19:00',
        'cupos_maximos' => 6, 'estado' => 'activo',
    ];
    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", $datos)->assertOk()->assertJsonPath('data.nombre', 'Curso editado');

    // Los cupos ya no se editan en el curso: el contador de la única matrícula directa (antigua) queda intacto.
    $this->panelComo($admin, 'PUT', "academico/cursos/{$curso->id}", [...$datos, 'cupos_maximos' => 0])->assertOk();
    expect($curso->fresh()->only(['cupos_maximos', 'cupos_disponibles']))->toBe(['cupos_maximos' => 5, 'cupos_disponibles' => 4]);
});

test('A2: el Excel de certificados marca «Sí» cuando el correo fue enviado', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = cursoFase0('A2-CUR');
    $est = estudianteFase0(1);
    $matricula = Matricula::create(['estudiante_id' => $est->id, 'curso_id' => $curso->id, 'fecha_matricula' => '2026-11-10', 'estado' => 'pendiente']);
    Certificado::forceCreate([
        'identificador' => (string) Str::uuid(), 'codigo' => 'HORUS-2026-A2', 'matricula_id' => $matricula->id,
        'estudiante_id' => $est->id, 'curso_id' => $curso->id, 'emitido_en' => now(), 'emitido_por' => $admin->id,
        'estado' => 'emitido', 'correo_enviado_at' => now(),
    ]);

    $filas = filasXlsx($this->panelComo($admin, 'POST', 'academico/certificados/exportar')->assertOk()->assertDownload());

    expect($filas)->toHaveCount(1)->and($filas[0][0])->toBe('HORUS-2026-A2')->and(end($filas[0]))->toBe('Sí');
});

test('A5: la exportación de ediciones respeta el filtro de curso enviado en el cuerpo', function (): void {
    $admin = $this->usuarioConRol('admin');
    edicionFase0(cursoFase0('A5-UNO'), 'CNV-A5-1');
    $otro = cursoFase0('A5-DOS');
    edicionFase0($otro, 'CNV-A5-2');

    $filas = filasXlsx($this->panelComo($admin, 'POST', 'academico/convocatorias/exportar', ['curso_id' => (string) $otro->id])->assertOk()->assertDownload());

    expect(array_column($filas, 0))->toBe(['CNV-A5-2']);
});

test('A4: abrir la siguiente edición sigue funcionando con el orden de bloqueo curso → edición', function (): void {
    $admin = $this->usuarioConRol('admin');
    $origen = edicionFase0(cursoFase0('A4-CUR'), 'CNV-A4-1');

    $this->panelComo($admin, 'POST', "academico/convocatorias/{$origen->identificador}/siguiente", [
        'fecha_inicio' => '2027-01-04', 'fecha_fin' => '2027-02-04',
    ])->assertSuccessful();

    expect(Convocatoria::query()->where('curso_id', $origen->curso_id)->count())->toBe(2);
    $this->panelComo($admin, 'POST', 'academico/convocatorias/00000000-0000-0000-0000-000000000000/siguiente', [
        'fecha_inicio' => '2027-01-04', 'fecha_fin' => '2027-02-04',
    ])->assertNotFound();
});
