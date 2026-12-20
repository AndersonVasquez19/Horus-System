<?php

declare(strict_types=1);

use App\Enums\EstadoCertificado;
use App\Models\Certificado;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Services\GestionCertificados;
use Illuminate\Support\Str;

/*
 * Verificación pública del certificado (la página del QR y del correo): qué datos expone la API y cuáles jamás.
 */

function vpCertificado(string $estado = 'emitido'): Certificado
{
    $curso = Curso::query()->firstOrCreate(['codigo' => 'VP-1'], ['nombre' => 'Curso verificación', 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 40,
        'precio' => 100, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo']);
    $e = Estudiante::create(['dni' => (string) random_int(70000000, 79999999), 'nombres' => 'Lucía María', 'apellidos' => 'Torres Díaz', 'email' => 'lucia@correo.test', 'estado' => 'activo']);
    $m = Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'fecha_matricula' => now()->toDateString(), 'estado' => 'pendiente', 'monto_pagado' => 0]);

    return Certificado::query()->create(['identificador' => (string) Str::uuid(), 'codigo' => 'HORUS-2026-'.random_int(1000, 9999), 'matricula_id' => $m->id,
        'estudiante_id' => $e->id, 'curso_id' => $curso->id, 'estado' => EstadoCertificado::from($estado), 'emitido_en' => now()]);
}

it('expone estado, curso, duración, edición e iniciales, y nada de datos personales', function (): void {
    $c = vpCertificado();

    $r = app(GestionCertificados::class)->verificarPublico($c->codigo);

    expect($r)->toMatchArray(['valido' => true, 'estado' => 'emitido', 'codigo' => $c->codigo, 'curso' => 'Curso verificación', 'duracion_horas' => 40, 'titular_abreviado' => 'L. M. T. D.'])
        ->and(array_keys($r))->toEqualCanonicalizing(['valido', 'estado', 'codigo', 'curso', 'duracion_horas', 'edicion', 'fecha_emision', 'titular_abreviado'])
        ->and($r['edicion'])->toBeNull();
    $texto = json_encode($r);
    expect($texto)->not->toContain('Lucía')->not->toContain('Torres')->not->toContain('lucia@')->not->toContain($c->estudiante->dni);
});

it('un certificado anulado se reporta como no válido y un código inexistente o mal formado no devuelve nada', function (): void {
    $c = vpCertificado('anulado');
    $gestion = app(GestionCertificados::class);

    expect($gestion->verificarPublico($c->codigo))->toMatchArray(['valido' => false, 'estado' => 'anulado'])
        ->and($gestion->verificarPublico('HORUS-2026-0000'))->toBeNull()
        ->and($gestion->verificarPublico("HORUS' OR 1=1"))->toBeNull();
});
