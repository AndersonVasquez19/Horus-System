<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Estudiante;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/*
 * Fase 6 de la auditoría de las secciones académicas (30/11/2026): importar estudiantes desde Excel en dos pasos.
 */

/** @param list<list<string|int|float|null>> $filas */
function impArchivo(array $filas): UploadedFile
{
    $libro = new Spreadsheet;
    $libro->getActiveSheet()->fromArray($filas, null, 'A1', true);
    $ruta = (string) tempnam(sys_get_temp_dir(), 'imp').'.xlsx';
    (new Xlsx($libro))->save($ruta);
    $libro->disconnectWorksheets();

    return new UploadedFile($ruta, 'estudiantes.xlsx', null, null, true);
}

function impSubir(TestCase $prueba, User $usuario, string $ruta, UploadedFile $archivo, array $campos = []): TestResponse
{
    config(['horus-web.service_token' => str_repeat('d', 32)]);

    return $prueba->actingAs($usuario)->withHeaders(['X-Horus-Web-Token' => str_repeat('d', 32), 'Accept' => 'application/json'])
        ->post("/api/panel/v1/academico/{$ruta}", ['archivo' => $archivo, ...$campos]);
}

function impPlanilla(): array
{
    return [
        ['DNI', 'Nombres', 'Apellidos', 'Email', 'Teléfono', 'Fecha nacimiento', 'Dirección'],
        ['72000001', 'Ana', 'Pérez Díaz', 'ANA@Example.com', '987 654 321', '23/04/1995', 'Jr. Uno 100'],
        [1234567, 'Luis', 'Rojas', '', '', '', ''],          // DNI guardado como número: recupera el cero
        ['72000002', 'Marta', 'Soto', 'ana@example.com', '', '', ''], // correo repetido en el archivo
        ['72000003', 'Pe1ro', 'Soto', '', '12345', '', ''],   // nombre y teléfono inválidos
        ['72000001', 'Otra', 'Persona', '', '', '', ''],      // DNI repetido en el archivo
        ['72000009', 'Ya', 'Registrado', '', '', '', ''],
    ];
}

test('la vista previa valida fila por fila sin escribir nada', function (): void {
    Estudiante::create(['dni' => '72000009', 'nombres' => 'Original', 'apellidos' => 'Intacto', 'estado' => 'activo']);

    $r = impSubir($this, $this->usuarioConRol('admin'), 'estudiantes/importar/vista-previa', impArchivo(impPlanilla()))->assertOk()->json('data');

    expect($r['resumen'])->toBe(['crear' => 2, 'omitir' => 1, 'error' => 3])
        ->and($r['huella'])->toHaveLength(64)
        ->and($r['filas'][1]['dni'])->toBe('01234567')
        ->and($r['filas'][2]['motivo'])->toContain('correo se repite')
        ->and($r['filas'][4]['motivo'])->toContain('DNI se repite')
        ->and(Estudiante::query()->count())->toBe(1);
});

test('la confirmación crea las filas válidas, no modifica a los existentes y audita sin datos personales', function (): void {
    Estudiante::create(['dni' => '72000009', 'nombres' => 'Original', 'apellidos' => 'Intacto', 'estado' => 'activo']);
    $admin = $this->usuarioConRol('admin');
    $archivo = impArchivo(impPlanilla());
    $huella = (string) hash_file('sha256', $archivo->getPathname());

    $r = impSubir($this, $admin, 'estudiantes/importar', $archivo, ['huella' => $huella])->assertOk()->json('data');

    expect($r['resumen'])->toBe(['creado' => 2, 'omitir' => 1, 'error' => 3])
        ->and(Estudiante::query()->count())->toBe(3)
        ->and(Estudiante::query()->where('dni', '72000009')->value('nombres'))->toBe('Original');
    $ana = Estudiante::query()->where('dni', '72000001')->firstOrFail();
    expect($ana->email)->toBe('ana@example.com')->and($ana->telefono)->toBe('987654321')
        ->and($ana->fecha_nacimiento->format('Y-m-d'))->toBe('1995-04-23')->and($ana->estado)->toBe('activo');

    $auditoria = AuditLog::query()->where('action', 'estudiantes_importados')->firstOrFail();
    expect($auditoria->changes)->toBe(['filas' => 6, 'creados' => 2, 'omitidos' => 1, 'con_error' => 3])
        ->and(json_encode($auditoria->changes))->not->toContain('Ana');
});

test('la confirmación exige la huella del archivo revisado', function (): void {
    $admin = $this->usuarioConRol('admin');

    impSubir($this, $admin, 'estudiantes/importar', impArchivo(impPlanilla()))->assertStatus(422);
    impSubir($this, $admin, 'estudiantes/importar', impArchivo(impPlanilla()), ['huella' => str_repeat('a', 64)])
        ->assertStatus(422)->assertJsonValidationErrors('archivo');
    expect(Estudiante::query()->count())->toBe(0);
});

test('rechaza una planilla sin los encabezados obligatorios', function (): void {
    impSubir($this, $this->usuarioConRol('admin'), 'estudiantes/importar/vista-previa', impArchivo([['dni', 'correo'], ['72000001', 'a@b.com']]))
        ->assertStatus(422)->assertJsonValidationErrors('archivo');
});

test('solo quien tiene estudiantes.importar puede usarla', function (): void {
    $coordinador = $this->usuarioConRol('coordinador');

    impSubir($this, $coordinador, 'estudiantes/importar/vista-previa', impArchivo(impPlanilla()))->assertForbidden();
    $this->panelComo($coordinador, 'GET', 'academico/estudiantes/importar/plantilla')->assertForbidden();
});

test('la migración concede el permiso solo a admin sin tocar los permisos dados a mano', function (): void {
    $this->usuarioConRol('admin');
    Role::findByName('secretaria', 'web')->givePermissionTo('cursos.publicar');
    Permission::query()->where('name', 'estudiantes.importar')->delete();
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $migracion = require database_path('migrations/2026_11_30_000107_add_estudiantes_importar_permission.php');

    $migracion->up();
    $migracion->up();

    expect(Role::findByName('admin', 'web')->hasPermissionTo('estudiantes.importar'))->toBeTrue()
        ->and(Role::findByName('coordinador', 'web')->hasPermissionTo('estudiantes.importar'))->toBeFalse()
        ->and(Role::findByName('secretaria', 'web')->hasPermissionTo('cursos.publicar'))->toBeTrue();
});

test('una fecha de nacimiento imposible o fuera de rango marca la fila con error', function (): void {
    $r = impSubir($this, $this->usuarioConRol('admin'), 'estudiantes/importar/vista-previa', impArchivo([
        ['dni', 'nombres', 'apellidos', 'fecha_nacimiento'],
        ['72000011', 'Ana', 'Uno', '31/02/1995'],
        ['72000012', 'Ana', 'Dos', '5/3/2015'],
        ['72000013', 'Ana', 'Tres', '5/3/1995'],
    ]))->assertOk()->json('data');

    expect(array_column($r['filas'], 'accion'))->toBe(['error', 'error', 'crear']);
});
