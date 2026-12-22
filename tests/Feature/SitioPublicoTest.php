<?php

declare(strict_types=1);

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\MensajeContacto;
use App\Models\NotificacionInterna;
use App\Models\Reclamacion;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

it('renderiza las páginas públicas principales y el catálogo', function (string $ruta, string $componente): void {
    $this->get($ruta)
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component($componente));
})->with([
    ['/', 'Sitio/Inicio'],
    ['/quienes-somos', 'Sitio/QuienesSomos'],
    ['/galeria', 'Sitio/Galeria'],
    ['/contactos', 'Sitio/Contactos'],
    ['/educacion/cursos', 'Sitio/Educacion/Cursos'],
    ['/educacion/capacitaciones', 'Sitio/Educacion/Capacitaciones'],
    ['/educacion/asesoramiento', 'Sitio/Educacion/Asesoramiento'],
    ['/legales/preguntas-frecuentes', 'Sitio/Legales/PreguntasFrecuentes'],
    ['/legales/libro-reclamaciones', 'Sitio/Legales/LibroReclamaciones'],
    ['/legales/politicas-privacidad', 'Sitio/Legales/PoliticasPrivacidad'],
    ['/legales/politicas-devolucion', 'Sitio/Legales/PoliticasDevolucion'],
    ['/legales/politicas-cookies', 'Sitio/Legales/PoliticasCookies'],
]);

it('devuelve 404 para las páginas retiradas de tecnologías', function (string $ruta): void {
    $this->get($ruta)->assertNotFound();
})->with([
    '/tecnologias',
    '/tecnologias/desarrollo-web',
    '/tecnologias/videovigilancia',
    '/tecnologias/soporte-mantenimiento',
]);

it('registra un mensaje de contacto público y genera notificación interna', function (): void {
    $this->post('/contactos', [
        'nombre' => 'Ana Pérez',
        'email' => 'ana@ejemplo.pe',
        'telefono' => '987654321',
        'asunto' => 'Información sobre cursos',
        'mensaje' => 'Quisiera conocer las próximas fechas de inicio en Cajamarca.',
    ])->assertRedirect()
        ->assertSessionHas('success');

    expect(MensajeContacto::query()->where('email', 'ana@ejemplo.pe')->exists())->toBeTrue();
    expect(NotificacionInterna::query()->where('titulo', 'Nuevo mensaje de contacto')->exists())->toBeTrue();
});

it('registra una hoja en el Libro de Reclamaciones con código correlativo y plazo hábil', function (): void {
    config(['reclamaciones.enabled' => true, 'reclamaciones.plazo_dias_habiles' => 15]);

    $this->post('/legales/libro-reclamaciones', [
        'tipo' => 'reclamo',
        'consumidor_nombre' => 'Luis Torres',
        'consumidor_documento_tipo' => 'DNI',
        'consumidor_documento' => '70123456',
        'consumidor_email' => 'luis@ejemplo.pe',
        'consumidor_telefono' => '912345678',
        'bien_tipo' => 'servicio',
        'monto_reclamado' => 150.00,
        'bien_descripcion' => 'Curso de capacitación profesional.',
        'detalle' => 'El certificado no se visualiza todavía en mi correo.',
        'pedido' => 'Solicito la emisión y envío del certificado digital.',
    ])->assertRedirect()
        ->assertSessionHas('success');

    $rec = Reclamacion::query()->first();
    expect($rec)->not->toBeNull();
    expect($rec?->codigo)->toStartWith('REC-');
    expect($rec?->estado)->toBe('recibida');
    expect($rec?->fecha_limite)->not->toBeNull();
});

it('verifica certificados emitidos, anulados e inexistentes por código QR', function (): void {
    $admin = User::factory()->create(['estado' => 'activo']);
    $admin->assignRole('admin');

    $estudiante = Estudiante::create([
        'dni' => '45123456',
        'nombres' => 'María',
        'apellidos' => 'Gómez',
        'estado' => 'activo',
    ]);

    $curso = Curso::create([
        'codigo' => 'CUR-001',
        'nombre' => 'Gestión Pública',
        'slug' => 'gestion-publica',
        'descripcion' => 'Programa práctico de gestión pública moderna.',
        'precio' => '250.00',
        'duracion_horas' => 40,
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'codigo' => 'ED-2026-01',
        'curso_id' => $curso->id,
        'nombre' => 'Edición 2026-I',
        'modalidad' => 'virtual',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 20,
        'cupos_ocupados' => 1,
        'estado' => 'abierta',
    ]);

    $matricula = Matricula::create([
        'codigo' => 'MAT-2026-0001',
        'estudiante_id' => $estudiante->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
        'monto_total' => '250.00',
        'monto_pagado' => '250.00',
        'estado' => 'pagada',
        'registrado_por' => $admin->id,
    ]);

    $cert = Certificado::create([
        'codigo' => 'CERT-2026-0001',
        'matricula_id' => $matricula->id,
        'estudiante_id' => $estudiante->id,
        'curso_id' => $curso->id,
        'estudiante_nombre' => $estudiante->nombre_completo,
        'estudiante_dni' => $estudiante->dni,
        'curso_nombre' => $curso->nombre,
        'duracion_horas' => 40,
        'fecha_emision' => now()->toDateString(),
        'estado' => 'emitido',
        'emitido_por' => $admin->id,
    ]);

    $this->get('/verificar/'.$cert->codigo)
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Verificacion/Certificado')
            ->where('codigo', 'CERT-2026-0001')
            ->where('certificado.estado', 'emitido')
            ->where('certificado.codigo', 'CERT-2026-0001')
        );

    $cert->update([
        'estado' => 'anulado',
        'motivo_anulacion' => 'Error de tipeo',
        'anulado_at' => now(),
        'anulado_por' => $admin->id,
    ]);

    $this->get('/verificar/'.$cert->codigo)
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Verificacion/Certificado')
            ->where('codigo', 'CERT-2026-0001')
            ->where('certificado.estado', 'anulado')
        );

    $this->get('/verificar/CERT-NO-EXISTE')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Verificacion/Certificado')
            ->where('codigo', 'CERT-NO-EXISTE')
            ->where('certificado', null)
        );
});
