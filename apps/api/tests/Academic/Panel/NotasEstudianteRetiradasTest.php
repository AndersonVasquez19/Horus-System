<?php

declare(strict_types=1);

use App\Models\Estudiante;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/*
 * Las notas internas del estudiante (y antes la vista 360°) se retiraron del panel y de la API por decisión del
 * propietario. Las notas ya guardadas se conservan en la base, igual que los contactos de cobranza históricos.
 */

function nerEstudiante(): Estudiante
{
    return Estudiante::create(['dni' => '78000001', 'nombres' => 'Lola', 'apellidos' => 'Tiempo', 'estado' => 'activo']);
}

test('la API ya no ofrece notas internas ni la línea de tiempo, y las notas guardadas se conservan', function (): void {
    $estudiante = nerEstudiante();
    $admin = $this->usuarioConRol('admin');
    DB::table('notas_estudiante')->insert(['identificador' => (string) Str::uuid(), 'estudiante_id' => $estudiante->id,
        'texto' => 'Nota anterior al retiro', 'registrado_por' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);

    $this->panelComo($admin, 'GET', "academico/estudiantes/{$estudiante->id}/notas")->assertNotFound();
    $this->panelComo($admin, 'POST', "academico/estudiantes/{$estudiante->id}/notas", ['texto' => 'No debe guardarse'])->assertNotFound();
    $this->panelComo($admin, 'GET', "academico/estudiantes/{$estudiante->id}/360")->assertNotFound();
    $detalle = $this->panelComo($admin, 'GET', "academico/estudiantes/{$estudiante->id}")->assertOk();

    expect(json_encode($detalle->json()))->not->toContain('Nota anterior al retiro')
        ->and(Route::has('api.panel.academico.estudiantes.notas'))->toBeFalse()
        ->and(Schema::hasTable('notas_estudiante'))->toBeTrue()
        ->and(DB::table('notas_estudiante')->pluck('texto')->all())->toBe(['Nota anterior al retiro']);
});
