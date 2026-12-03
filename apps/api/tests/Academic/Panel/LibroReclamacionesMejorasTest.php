<?php

declare(strict_types=1);

use App\Models\Reclamacion;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Support\Str;

beforeEach(function (): void {
    $this->seed(RolesAndPermissionsSeeder::class);
});

it('expone el código del libro virtual por defecto y en el endpoint público del formulario', function (): void {
    $token = str_repeat('t', 40);
    config([
        'horus-web.service_token' => $token,
        'reclamaciones.proveedor.codigo_libro' => 'LRV-HORUS-2026-001',
    ]);

    expect(config('reclamaciones.proveedor.codigo_libro'))->toBe('LRV-HORUS-2026-001');

    $this->withHeaders([
        'X-Horus-Web-Token' => $token,
        'X-Horus-Visitante' => str_repeat('a', 64),
    ])
        ->getJson('/api/public/v1/reclamaciones/formulario')
        ->assertOk()
        ->assertJsonPath('codigo_libro', 'LRV-HORUS-2026-001');
});

it('permite descargar el PDF individual de la hoja y buscar reclamaciones en Ctrl+K', function (): void {
    $admin = User::factory()->create(['name' => 'Administrador Libro'])->assignRole('admin');
    $uuid = (string) Str::uuid();

    $reclamacion = new Reclamacion;
    $reclamacion->forceFill([
        'identificador' => $uuid,
        'token_envio' => (string) Str::uuid(),
        'numero' => '000000001-2026',
        'tipo' => 'reclamo',
        'estado' => 'abierto',
        'canal' => 'web',
        'nombres' => 'Lucía',
        'apellidos' => 'Vargas Mendoza',
        'tipo_documento' => 'dni',
        'numero_documento' => '74561230',
        'domicilio' => 'Av. Perú 123, Cajamarca',
        'telefono' => '987654321',
        'email' => 'lucia@example.com',
        'bien_tipo' => 'servicio',
        'bien_descripcion' => 'Curso de capacitación',
        'monto_bien' => '150.00',
        'detalle' => 'Detalle de prueba para la hoja de reclamación.',
        'pedido' => 'Solicito reprogramación del curso.',
        'canal_respuesta' => 'correo',
        'recibida_at' => now(),
        'informado_at' => now(),
        'fecha_limite' => now()->addDays(15)->toDateString(),
        'privacidad_version' => '2026-11-28',
    ])->save();

    $this->panelComo($admin, 'GET', "compartido/reclamaciones/{$uuid}/pdf")
        ->assertOk()
        ->assertHeader('Content-Type', 'application/pdf');

    $this->panelComo($admin, 'GET', 'academico/busqueda?q=000000001-2026')
        ->assertOk()
        ->assertJsonPath('data.grupos.reclamaciones.0.identificador', $uuid);
});
