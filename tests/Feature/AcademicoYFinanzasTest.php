<?php

declare(strict_types=1);

use App\Domain\Academico\CatalogoPublicoService;
use App\Domain\Academico\MatriculaService;
use App\Domain\Academico\PurgaEstudianteService;
use App\Domain\Certificados\CertificadoService;
use App\Domain\Finanzas\FinanzasService;
use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Models\Estudiante;
use App\Models\MetodoPago;
use App\Models\User;
use App\Support\ReniecService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

it('solo expone en el catálogo público los cursos con publicación marcada como visible', function (): void {
    $visible = Curso::create([
        'codigo' => 'CUR-VIS',
        'nombre' => 'Curso Visible',
        'slug' => 'curso-visible',
        'descripcion' => 'Curso visible en la web pública.',
        'precio' => '180.00',
        'duracion_horas' => 24,
        'estado' => 'activo',
    ]);

    CursoPublicacion::create([
        'curso_id' => $visible->id,
        'publicado' => true,
        'titulo_publico' => 'Curso Visible Publico',
        'resumen' => 'Resumen visible para el catálogo público.',
        'modalidad_publica' => 'virtual',
        'publicado_at' => now(),
    ]);

    Curso::create([
        'codigo' => 'CUR-OCU',
        'nombre' => 'Curso Oculto',
        'slug' => 'curso-oculto',
        'descripcion' => 'Curso no publicado en la web pública.',
        'precio' => '200.00',
        'duracion_horas' => 16,
        'estado' => 'activo',
    ]);

    $catalogo = app(CatalogoPublicoService::class)->cursosVigentes();

    expect($catalogo)->toHaveCount(1);
    expect($catalogo->first()['titulo'] ?? null)->toBe('Curso Visible Publico');
});

it('gestiona matrícula, cupos, pagos inmutables sin sobrepago, reverso y certificados con bloqueo por deuda', function (): void {
    $admin = User::factory()->create(['estado' => 'activo']);
    $admin->assignRole('admin');

    $estudiante = Estudiante::create([
        'dni' => '71234567',
        'nombres' => 'Carlos',
        'apellidos' => 'Ramírez',
        'estado' => 'activo',
    ]);

    $curso = Curso::create([
        'codigo' => 'CUR-FIN',
        'nombre' => 'Finanzas Corporativas',
        'slug' => 'finanzas-corporativas',
        'descripcion' => 'Curso de finanzas y gestión de pagos.',
        'precio' => '300.00',
        'duracion_horas' => 30,
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'codigo' => 'ED-FIN-01',
        'curso_id' => $curso->id,
        'nombre' => 'Edición Única',
        'modalidad' => 'presencial',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 1,
        'cupos_ocupados' => 0,
        'estado' => 'abierta',
    ]);

    $metodo = MetodoPago::query()->firstOrFail();

    $matriculaService = app(MatriculaService::class);
    $finanzas = app(FinanzasService::class);
    $certificados = app(CertificadoService::class);

    $matricula = $matriculaService->crear([
        'estudiante_id' => $estudiante->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
    ], $admin->id);

    expect($conv->fresh()?->cupos_ocupados)->toBe(1);
    expect($matricula->obligacion)->not->toBeNull();
    expect((string) $matricula->obligacion?->saldo_pendiente)->toBe('300.00');

    // Impide matrícula duplicada vigente en el mismo curso.
    expect(fn () => $matriculaService->crear([
        'estudiante_id' => $estudiante->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
    ], $admin->id))->toThrow(ValidationException::class);

    // Impide emitir certificado con deuda pendiente.
    expect(fn () => $certificados->emitir($matricula, $admin->id))
        ->toThrow(ValidationException::class);

    // Impide sobrepago.
    expect(fn () => $finanzas->registrarPago($matricula->obligacion, [
        'metodo_pago_id' => $metodo->id,
        'monto' => '350.00',
        'fecha_pago' => now()->toDateString(),
        'confirmar_ahora' => true,
    ], $admin->id))->toThrow(ValidationException::class);

    // Pago parcial pendiente luego confirmado.
    $tx1 = $finanzas->registrarPago($matricula->obligacion, [
        'metodo_pago_id' => $metodo->id,
        'monto' => '100.00',
        'fecha_pago' => now()->toDateString(),
        'confirmar_ahora' => false,
    ], $admin->id);

    expect((string) $matricula->obligacion?->fresh()?->saldo_pendiente)->toBe('300.00');

    $finanzas->confirmarTransaccion($tx1, $admin->id);
    expect((string) $matricula->obligacion?->fresh()?->saldo_pendiente)->toBe('200.00');
    expect($matricula->obligacion?->fresh()?->estado)->toBe('parcial');

    // Reverso compensatorio restaura saldo sin borrar la transacción.
    $reverso = $finanzas->reversarTransaccion($tx1, 'Error en monto', $admin->id);
    expect($reverso->tipo)->toBe('reverso');
    expect($tx1->fresh()?->estado)->toBe('reversado');
    expect((string) $matricula->obligacion?->fresh()?->saldo_pendiente)->toBe('300.00');

    // Pago total confirmado permite emitir certificado.
    $finanzas->registrarPago($matricula->obligacion, [
        'metodo_pago_id' => $metodo->id,
        'monto' => '300.00',
        'fecha_pago' => now()->toDateString(),
        'confirmar_ahora' => true,
    ], $admin->id);

    expect($matricula->fresh()?->estado)->toBe('pagada');

    $cert = $certificados->emitir($matricula->fresh(), $admin->id);
    expect($cert->estado)->toBe('emitido');
    expect($cert->codigo)->toStartWith('CERT-');

    // Anular matrícula libera cupo y anula certificado.
    $matriculaService->anular($matricula->fresh(), 'Retiro voluntario', $admin->id);
    expect($conv->fresh()?->cupos_ocupados)->toBe(0);
    expect($cert->fresh()?->estado)->toBe('anulado');
});

it('purga definitivamente un estudiante con su historial y libera cupo', function (): void {
    $admin = User::factory()->create(['estado' => 'activo']);
    $admin->assignRole('admin');

    $estudiante = Estudiante::create([
        'dni' => '72223334',
        'nombres' => 'Sofía',
        'apellidos' => 'Mendoza',
        'estado' => 'activo',
    ]);

    $curso = Curso::create([
        'codigo' => 'CUR-PUR',
        'nombre' => 'Curso Purga',
        'slug' => 'curso-purga',
        'descripcion' => 'Curso para probar purga de estudiante.',
        'precio' => '100.00',
        'duracion_horas' => 10,
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'codigo' => 'ED-PUR-01',
        'curso_id' => $curso->id,
        'nombre' => 'Edición Purga',
        'modalidad' => 'virtual',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 5,
        'cupos_ocupados' => 0,
        'estado' => 'abierta',
    ]);

    $matricula = app(MatriculaService::class)->crear([
        'estudiante_id' => $estudiante->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
    ], $admin->id);

    expect($conv->fresh()?->cupos_ocupados)->toBe(1);

    app(PurgaEstudianteService::class)->purgar($estudiante, $admin->id);

    expect(Estudiante::withTrashed()->find($estudiante->id))->toBeNull();
    expect(Certificado::query()->where('matricula_id', $matricula->id)->exists())->toBeFalse();
    expect($conv->fresh()?->cupos_ocupados)->toBe(0);
});

it('consulta DNI en Decolecta mediante HTTP simulado sin salir a la red', function (): void {
    config([
        'services.reniec.token' => 'token-falso-solo-prueba',
        'services.reniec.url' => 'https://api.decolecta.com/v1/reniec/dni',
    ]);

    Http::fake([
        'api.decolecta.com/*' => Http::response([
            'first_name' => 'JUAN CARLOS',
            'first_last_name' => 'PEREZ',
            'second_last_name' => 'LOPEZ',
        ], 200),
    ]);

    $res = app(ReniecService::class)->consultarDni('45678901');

    expect($res['ok'])->toBeTrue();
    expect($res['data']['nombres'] ?? null)->toBe('JUAN CARLOS');
    expect($res['data']['apellidos'] ?? null)->toBe('PEREZ LOPEZ');

    $invalido = app(ReniecService::class)->consultarDni('123');
    expect($invalido['ok'])->toBeFalse();
});
