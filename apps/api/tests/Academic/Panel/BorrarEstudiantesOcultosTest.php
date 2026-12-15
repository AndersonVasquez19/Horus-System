<?php

declare(strict_types=1);

use App\Models\Estudiante;

/*
 * Los estudiantes que se «eliminaron» antes del 14/12/2026 quedaron ocultos: sin la pestaña «Eliminados» no se ven y su
 * DNI sigue ocupado. Este comando de un solo uso los borra de verdad; sin confirmación solo cuenta.
 */

function boDatos(string $dni): Estudiante
{
    return Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'estado' => 'activo']);
}

it('solo cuenta si no se confirma', function (): void {
    $this->usuarioConRol('admin');
    boDatos('76000001')->delete();

    $this->artisan('horus:borrar-estudiantes-eliminados')->expectsOutputToContain('Estudiantes ocultos: 1')->assertSuccessful();
    $this->artisan('horus:borrar-estudiantes-eliminados --aplicar')->assertFailed();

    expect(Estudiante::withTrashed()->count())->toBe(1);
});

it('borra solo los ocultos cuando se confirma', function (): void {
    $this->usuarioConRol('admin');
    boDatos('76000002')->delete();
    $visible = boDatos('76000003');

    $this->artisan('horus:borrar-estudiantes-eliminados --aplicar --confirmo')->expectsOutputToContain('Borrados: 1')->assertSuccessful();

    expect(Estudiante::withTrashed()->pluck('id')->all())->toBe([$visible->id]);
});
