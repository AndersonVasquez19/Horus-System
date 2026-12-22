<?php

declare(strict_types=1);

use App\Jobs\EnviarCorreoAvisoJob;
use App\Models\AvisoExterno;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\NotificacionInterna;
use App\Models\ObligacionPago;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Mail;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

it('mantiene los correos transaccionales apagados por defecto y registra AvisoExterno al activarlos', function (): void {
    Mail::fake();

    expect((bool) config('academico.matricula_mail_enabled'))->toBeFalse();
    expect((bool) config('academico.certificado_mail_enabled'))->toBeFalse();
    expect((bool) config('reclamaciones.mail_enabled'))->toBeFalse();

    $est = Estudiante::create([
        'dni' => '73445566',
        'nombres' => 'Lucía',
        'apellidos' => 'Vargas',
        'email' => 'lucia@ejemplo.pe',
        'estado' => 'activo',
    ]);

    $curso = Curso::create([
        'codigo' => 'CUR-MAIL',
        'nombre' => 'Curso Mail',
        'slug' => 'curso-mail',
        'descripcion' => 'Descripción del curso.',
        'modalidad' => 'virtual',
        'duracion_horas' => 12,
        'precio' => '100.00',
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'curso_id' => $curso->id,
        'codigo' => 'ED-MAIL-01',
        'nombre' => 'Edición Mail',
        'modalidad' => 'virtual',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 10,
        'cupos_ocupados' => 1,
        'estado' => 'abierta',
    ]);

    $mat = Matricula::create([
        'codigo' => 'MAT-MAIL-0001',
        'estudiante_id' => $est->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
        'monto_total' => '100.00',
        'monto_pagado' => '0.00',
        'estado' => 'pendiente',
    ]);

    // Con flag en false no envía ni crea AvisoExterno.
    (new EnviarCorreoAvisoJob('matricula_bienvenida', 'lucia@ejemplo.pe', (string) $mat->id, "test-off-{$mat->id}"))->handle();
    expect(AvisoExterno::query()->count())->toBe(0);

    // Con flag simulado en true registra AvisoExterno y envía.
    config(['academico.matricula_mail_enabled' => true]);
    (new EnviarCorreoAvisoJob('matricula_bienvenida', 'lucia@ejemplo.pe', (string) $mat->id, "test-on-{$mat->id}"))->handle();
    expect(AvisoExterno::query()->where('tipo', 'matricula_bienvenida')->where('estado', 'sent')->exists())->toBeTrue();
    Mail::assertSentCount(1);
});

it('valida firmas Svix HMAC en el webhook de Resend y actualiza el estado del aviso', function (): void {
    $rawKey = 'clave-secreta-webhook-test';
    config(['services.resend.webhook_secret' => 'whsec_'.base64_encode($rawKey)]);

    $aviso = AvisoExterno::create([
        'canal' => 'email',
        'tipo' => 'matricula_bienvenida',
        'destinatario' => 'destino@ejemplo.pe',
        'proveedor_id' => 'email_123',
        'idempotency_key' => 'webhook-test-001',
        'estado' => 'sent',
        'intentos' => 1,
    ]);

    $payload = json_encode(['type' => 'email.delivered', 'data' => ['email_id' => 'email_123']]);
    $msgId = 'msg_001';
    $timestamp = (string) time();
    $sig = 'v1,'.base64_encode(hash_hmac('sha256', "{$msgId}.{$timestamp}.{$payload}", $rawKey, true));

    // Firma inválida -> 401
    $this->call('POST', '/api/webhooks/resend', [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_SVIX_ID' => $msgId,
        'HTTP_SVIX_TIMESTAMP' => $timestamp,
        'HTTP_SVIX_SIGNATURE' => 'v1,firma-falsa',
    ], $payload)->assertUnauthorized();

    // Firma válida -> 200 y actualiza estado a delivered
    $this->call('POST', '/api/webhooks/resend', [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_SVIX_ID' => $msgId,
        'HTTP_SVIX_TIMESTAMP' => $timestamp,
        'HTTP_SVIX_SIGNATURE' => $sig,
    ], $payload)->assertOk();

    expect($aviso->fresh()?->estado)->toBe('delivered');
});

it('genera recordatorios internos idempotentes de deudas vencidas y bloquea login tras 5 fallos', function (): void {
    $est = Estudiante::create([
        'dni' => '76554433',
        'nombres' => 'Mateo',
        'apellidos' => 'Quispe',
        'estado' => 'activo',
    ]);
    $curso = Curso::create([
        'codigo' => 'CUR-REC',
        'nombre' => 'Curso Recordatorio',
        'slug' => 'curso-recordatorio',
        'descripcion' => 'Descripción.',
        'modalidad' => 'virtual',
        'duracion_horas' => 8,
        'precio' => '90.00',
        'estado' => 'activo',
    ]);
    $conv = Convocatoria::create([
        'curso_id' => $curso->id,
        'codigo' => 'ED-REC-01',
        'nombre' => 'Edición REC',
        'modalidad' => 'virtual',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 10,
        'cupos_ocupados' => 1,
        'estado' => 'abierta',
    ]);
    $mat = Matricula::create([
        'codigo' => 'MAT-REC-0001',
        'estudiante_id' => $est->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->subDays(15)->toDateString(),
        'monto_total' => '90.00',
        'monto_pagado' => '0.00',
        'estado' => 'pendiente',
    ]);
    ObligacionPago::create([
        'matricula_id' => $mat->id,
        'concepto' => 'Matrícula',
        'moneda' => 'PEN',
        'monto_total' => '90.00',
        'monto_pagado' => '0.00',
        'saldo_pendiente' => '90.00',
        'fecha_vencimiento' => now()->subDays(3)->toDateString(),
        'estado' => 'pendiente',
    ]);

    config(['academico.recordatorios_internos_enabled' => true]);
    $this->artisan('horus:recordatorios')->assertSuccessful();
    $this->artisan('horus:recordatorios')->assertSuccessful();

    expect(NotificacionInterna::query()->where('titulo', 'like', 'Deudas vencidas%')->count())->toBe(1);

    // Bloqueo automático tras 5 intentos fallidos
    $admin = User::factory()->create([
        'email' => 'bloqueo@horus.test',
        'password' => bcrypt('Correcta#2026'),
        'estado' => 'activo',
    ]);
    $admin->assignRole('admin');

    for ($i = 0; $i < 5; $i++) {
        $this->post('/login', ['email' => 'bloqueo@horus.test', 'password' => 'incorrecta']);
    }

    expect($admin->fresh()?->estaBloqueado())->toBeTrue();
});
