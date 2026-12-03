<?php

namespace Tests\Feature;

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\CreaConvocatorias;
use Tests\Support\LlamaMatriculasDelPanel;
use Tests\TestCase;

class AdminMatriculaTest extends TestCase
{
    use CreaConvocatorias;
    use LlamaMatriculasDelPanel;
    use RefreshDatabase;

    public function test_store_decrements_convocatoria_seats_and_rejects_active_duplicates(): void
    {
        $curso = $this->makeCourse(['cupos_maximos' => 2, 'cupos_disponibles' => 2]);
        $convocatoria = $this->convocatoriaPara($curso, 2);
        $estudiante = $this->makeStudent('70123456');
        $datos = $this->matriculaData($estudiante, $curso, ['convocatoria' => $convocatoria->identificador]);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', '', $datos)
            ->assertCreated()
            ->assertJsonStructure(['message']);

        // El cupo sale de la convocatoria; el del curso no cambia.
        $this->assertSame(1, $convocatoria->fresh()->cupos_disponibles);
        $this->assertSame(2, $curso->fresh()->cupos_disponibles);

        $this->panelMatriculas('POST', '', $datos)
            ->assertUnprocessable()->assertJsonValidationErrors([
                'estudiante_id' => 'El estudiante ya está matriculado en este curso.',
            ]);

        $this->assertSame(1, $convocatoria->fresh()->cupos_disponibles);
        $this->assertSame(1, Matricula::count());
    }

    public function test_store_requires_a_convocatoria(): void
    {
        $curso = $this->makeCourse();
        $estudiante = $this->makeStudent('70123456');

        $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', '', $this->matriculaData($estudiante, $curso))
            ->assertUnprocessable()->assertJsonValidationErrors([
                'convocatoria' => 'Debes seleccionar una convocatoria abierta con cupos disponibles.',
            ]);

        $this->assertSame(5, $curso->fresh()->cupos_disponibles);
        $this->assertSame(0, Matricula::count());
    }

    public function test_store_rejects_convocatorias_without_available_seats(): void
    {
        $curso = $this->makeCourse(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        $convocatoria = $this->convocatoriaPara($curso, 0, maximo: 1);
        $estudiante = $this->makeStudent('70123456');

        $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', '', $this->matriculaData($estudiante, $curso, ['convocatoria' => $convocatoria->identificador]))
            ->assertUnprocessable()->assertJsonValidationErrors([
                'convocatoria' => 'La convocatoria no tiene cupos disponibles.',
            ]);

        $this->assertSame(0, $convocatoria->fresh()->cupos_disponibles);

        $this->assertSame(0, Matricula::count());
    }

    public function test_update_transfers_and_releases_seats_when_course_or_status_changes(): void
    {
        $cursoOriginal = $this->makeCourse(['codigo' => 'CUR-001', 'cupos_maximos' => 2, 'cupos_disponibles' => 2]);
        $cursoNuevo = $this->makeCourse(['codigo' => 'CUR-002', 'cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        $estudiante = $this->makeStudent('70123456');
        $matricula = $this->makeEnrollment($estudiante, $cursoOriginal);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('PUT', (string) $matricula->id, $this->matriculaData($estudiante, $cursoOriginal, [
                'observaciones' => 'Cambio de datos',
            ]))
            ->assertOk();

        $this->assertSame(1, $cursoOriginal->fresh()->cupos_disponibles);

        $this->panelMatriculas('PUT', (string) $matricula->id, $this->matriculaData($estudiante, $cursoNuevo))
            ->assertOk();

        $this->assertSame(2, $cursoOriginal->fresh()->cupos_disponibles);
        $this->assertSame(0, $cursoNuevo->fresh()->cupos_disponibles);

        $this->panelMatriculas('PUT', (string) $matricula->id, $this->matriculaData($estudiante, $cursoNuevo, [
            'estado' => 'anulada',
            'motivo' => 'Cambio de estado de prueba',
        ]))
            ->assertOk();

        $this->assertSame(1, $cursoNuevo->fresh()->cupos_disponibles);

        $this->panelMatriculas('PUT', (string) $matricula->id, $this->matriculaData($estudiante, $cursoNuevo))
            ->assertOk();

        $this->assertSame(0, $cursoNuevo->fresh()->cupos_disponibles);
    }

    public function test_anular_releases_a_seat_only_once(): void
    {
        $curso = $this->makeCourse(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        $estudiante = $this->makeStudent('70123456');
        $matricula = $this->makeEnrollment($estudiante, $curso);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', $matricula->id.'/anular', ['motivo' => 'Anulación de prueba'])
            ->assertOk()
            ->assertJsonStructure(['message']);

        $this->assertSame(1, $curso->fresh()->cupos_disponibles);
        $this->assertSame('anulada', $matricula->fresh()->estado);

        $this->panelMatriculas('POST', $matricula->id.'/anular', ['motivo' => 'Anulación repetida'])
            ->assertOk();

        $this->assertSame(1, $curso->fresh()->cupos_disponibles);
    }

    public function test_soft_delete_releases_and_restore_reacquires_a_seat(): void
    {
        $curso = $this->makeCourse(['cupos_maximos' => 1, 'cupos_disponibles' => 1]);
        $estudiante = $this->makeStudent('70123456');
        $matricula = $this->makeEnrollment($estudiante, $curso);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('DELETE', (string) $matricula->id, ['motivo' => 'Eliminación de prueba'])
            ->assertOk();

        $this->assertSame(1, $curso->fresh()->cupos_disponibles);
        $this->assertSoftDeleted('matriculas', ['id' => $matricula->id]);

        $this->panelMatriculas('POST', $matricula->id.'/restaurar')
            ->assertOk()
            ->assertJsonStructure(['message']);

        $this->assertSame(0, $curso->fresh()->cupos_disponibles);
        $this->assertNotSoftDeleted('matriculas', ['id' => $matricula->id]);
    }

    public function test_restore_rejects_when_the_course_has_no_available_seats(): void
    {
        $curso = $this->makeCourse(['cupos_maximos' => 2, 'cupos_disponibles' => 2]);
        $estudianteEliminado = $this->makeStudent('70123456');
        $matriculaEliminada = $this->makeEnrollment($estudianteEliminado, $curso);
        $this->actingAs($this->adminUser())
            ->panelMatriculas('DELETE', (string) $matriculaEliminada->id, ['motivo' => 'Eliminación temporal'])
            ->assertOk();
        $this->makeEnrollment($this->makeStudent('70123457'), $curso);
        $this->makeEnrollment($this->makeStudent('70123458'), $curso);

        $this->panelMatriculas('POST', $matriculaEliminada->id.'/restaurar')
            ->assertUnprocessable()->assertJsonValidationErrors([
                'curso_id' => 'El curso no tiene cupos disponibles para restaurar esta matrícula.',
            ]);

        $this->assertSoftDeleted('matriculas', ['id' => $matriculaEliminada->id]);
        $this->assertSame(0, $curso->fresh()->cupos_disponibles);
    }

    public function test_csv_export_applies_state_and_course_filters_and_has_utf8_bom(): void
    {
        $curso = $this->makeCourse(['codigo' => 'CUR-001']);
        $otroCurso = $this->makeCourse(['codigo' => 'CUR-002']);
        $estudianteUno = $this->makeStudent('70123456');
        $estudianteDos = $this->makeStudent('70123457');
        $estudianteTres = $this->makeStudent('70123458');
        $pagada = $this->makeEnrollment($estudianteUno, $curso, ['estado' => 'pagada', 'monto_pagado' => 150]);
        $this->makeEnrollment($estudianteDos, $curso, ['estado' => 'pendiente']);
        $this->makeEnrollment($estudianteTres, $otroCurso, ['estado' => 'pagada', 'monto_pagado' => 150]);

        $response = $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', 'exportar', ['estado' => 'pagada', 'curso_id' => $curso->id]);

        $response->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->assertMatchesRegularExpression(
            '/filename=matriculas_\d{8}_\d{6}\.xlsx/',
            $response->headers->get('content-disposition'),
        );

        $ruta = $response->baseResponse->getFile()->getPathname();
        try {
            $hoja = \PhpOffice\PhpSpreadsheet\IOFactory::load($ruta)->getActiveSheet();
            $this->assertSame(['ID', 'DNI', 'Estudiante', 'Curso', 'Código Curso', 'Fecha', 'Estado', 'Monto'], $hoja->rangeToArray('A6:H6')[0]);
            $this->assertSame($pagada->id, (int) $hoja->getCell('A7')->getValue());
            $this->assertSame('CUR-001', (string) $hoja->getCell('E7')->getValue());
            $this->assertSame(8, $hoja->getHighestDataRow());
        } finally {
            @unlink($ruta);
        }
    }

    public function test_matricula_list_filters_by_state_and_course(): void
    {
        $curso = $this->makeCourse(['codigo' => 'CUR-001', 'nombre' => 'Curso principal']);
        $otroCurso = $this->makeCourse(['codigo' => 'CUR-002', 'nombre' => 'Curso alternativo']);
        $estudianteUno = $this->makeStudent('70123456');
        $estudianteDos = $this->makeStudent('70123457');
        $this->makeEnrollment($estudianteUno, $curso, ['estado' => 'pagada']);
        $this->makeEnrollment($estudianteDos, $otroCurso, ['estado' => 'pendiente']);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('GET', '', ['estado' => 'pagada', 'curso_id' => $curso->id])
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.curso.id', $curso->id);
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function formFields(): iterable
    {
        foreach (['estudiante_id', 'curso_id', 'fecha_matricula', 'estado', 'monto_pagado', 'observaciones'] as $campo) {
            yield $campo => [$campo];
        }
    }

    /**
     * Un campo enviado como array (campo[]=x) lo rechaza la validación; al volver a mostrar el
     * formulario, old() devuelve ese array y la vista no debe convertirlo a texto (error 500).
     */
    #[DataProvider('formFields')]
    public function test_create_form_redisplays_array_shaped_input_without_server_error(string $campo): void
    {
        $curso = $this->makeCourse();
        $this->makeStudent('70000001');
        $estudiante = $this->makeStudent('70123456');
        $datos = $this->matriculaData($estudiante, $curso, ['monto_pagado' => '10', 'observaciones' => 'Nota']);
        $datos[$campo] = [(string) $datos[$campo]];

        $this->actingAs($this->adminUser())
            ->panelMatriculas('POST', '', $datos)
            ->assertUnprocessable()->assertJsonValidationErrors($campo);

        $this->assertSame(0, Matricula::count());
        $this->assertSame(5, $curso->fresh()->cupos_disponibles);
    }

    public function test_array_shaped_ids_are_not_reselected_as_valid_options(): void
    {
        $curso = $this->makeCourse();
        $this->makeStudent('70000001');
        $estudiante = $this->makeStudent('70123456');
        $this->assertNotSame($curso->id, $estudiante->id);
        $admin = $this->adminUser();

        $this->actingAs($admin)
            ->panelMatriculas('POST', '', $this->matriculaData($estudiante, $curso, [
                'curso_id' => [(string) $curso->id],
            ]))
            ->assertUnprocessable()->assertJsonValidationErrors('curso_id');

        $this->panelMatriculas('POST', '', $this->matriculaData($estudiante, $curso, [
            'estudiante_id' => [(string) $estudiante->id],
        ]))->assertUnprocessable()->assertJsonValidationErrors('estudiante_id');

        $this->assertSame(0, Matricula::count());
    }

    public function test_edit_form_redisplays_array_shaped_input_without_server_error(): void
    {
        $curso = $this->makeCourse();
        $estudiante = $this->makeStudent('70123456');
        $matricula = $this->makeEnrollment($estudiante, $curso);

        $this->actingAs($this->adminUser())
            ->panelMatriculas('PUT', (string) $matricula->id, [
                'estudiante_id' => [(string) $estudiante->id],
                'curso_id' => [(string) $curso->id],
                'fecha_matricula' => ['2026-03-15'],
                'estado' => ['pagada'],
                'monto_pagado' => ['10'],
                'observaciones' => ['Nota'],
            ])
            ->assertUnprocessable()->assertJsonValidationErrors(['estudiante_id', 'curso_id', 'fecha_matricula', 'estado', 'monto_pagado', 'observaciones']);

        $this->assertSame('pendiente', $matricula->fresh()->estado);
    }

    private function makeCourse(array $attributes = []): Curso
    {
        return Curso::create(array_replace([
            'codigo' => 'CUR-TEST',
            'nombre' => 'Curso de prueba',
            'descripcion' => 'Descripción del curso.',
            'categoria' => 'tecnologia',
            'duracion_horas' => 20,
            'precio' => 150,
            'modalidad' => 'virtual',
            'horario' => 'Lunes, 18:00-20:00',
            'cupos_maximos' => 5,
            'cupos_disponibles' => 5,
            'estado' => 'activo',
        ], $attributes));
    }

    private function makeStudent(string $dni): Estudiante
    {
        return Estudiante::create([
            'dni' => $dni,
            'nombres' => 'Estudiante',
            'apellidos' => 'De Prueba',
            'estado' => 'activo',
        ]);
    }

    private function makeEnrollment(Estudiante $estudiante, Curso $curso, array $attributes = []): Matricula
    {
        $matricula = Matricula::create(array_replace([
            'estudiante_id' => $estudiante->id,
            'curso_id' => $curso->id,
            'fecha_matricula' => now()->toDateString(),
            'estado' => 'pendiente',
            'monto_pagado' => null,
        ], $attributes));

        if ($matricula->estado !== 'anulada') {
            $curso->decrement('cupos_disponibles');
        }

        return $matricula;
    }

    private function matriculaData(Estudiante $estudiante, Curso $curso, array $attributes = []): array
    {
        return array_replace([
            'estudiante_id' => $estudiante->id,
            'curso_id' => $curso->id,
            'fecha_matricula' => \App\Support\HoraLocal::hoy(),
            'estado' => 'pendiente',
            'observaciones' => null,
        ], $attributes);
    }
}
