<?php

declare(strict_types=1);

use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use PhpOffice\PhpSpreadsheet\IOFactory;

/*
 * Las exportaciones leen relaciones con `$m->convocatoria->codigo ?? '—'` (sin `?->`): `??` funciona como `isset`, así que
 * una relación nula (matrícula histórica sin convocatoria) o un dato vacío (estudiante sin teléfono ni correo) se muestra
 * como «—» sin error. Esta prueba lo fija tras quitar los `?->` que PHPStan marcaba como innecesarios (03/12/2026).
 */
test('las exportaciones del curso toleran una matrícula histórica sin convocatoria y datos de contacto vacíos', function (): void {
    $admin = $this->usuarioConRol('admin');
    $curso = Curso::create([
        'codigo' => 'NUL-01', 'nombre' => 'Curso Relaciones Nulas', 'descripcion' => 'Descripción del curso', 'categoria' => 'tecnologia',
        'duracion_horas' => 20, 'precio' => '100.00', 'modalidad' => 'virtual', 'horario' => 'Lun 19:00',
        'cupos_maximos' => 5, 'cupos_disponibles' => 4, 'estado' => 'activo',
    ]);
    $estudiante = Estudiante::create(['dni' => '76100001', 'nombres' => 'Rosa', 'apellidos' => 'Historica', 'estado' => 'activo']);
    Matricula::create([
        'estudiante_id' => $estudiante->id, 'curso_id' => $curso->id, 'convocatoria_id' => null,
        'fecha_matricula' => '2026-10-15', 'estado' => 'pendiente',
    ]);

    $excel = $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/estudiantes/excel")->assertOk()->assertDownload();
    $ruta = $excel->baseResponse->getFile()->getPathname();
    try {
        $fila = IOFactory::load($ruta)->getActiveSheet()->rangeToArray('A7:E7')[0];
        // DNI, Estudiante, Convocatoria, Teléfono, Correo
        expect($fila)->toBe(['76100001', 'Historica, Rosa', '—', '—', '—']);
    } finally {
        @unlink($ruta);
    }

    $pdf = $this->panelComo($admin, 'POST', "academico/cursos/{$curso->id}/estudiantes/pdf")->assertOk();
    expect($pdf->getContent())->toStartWith('%PDF-');
});
