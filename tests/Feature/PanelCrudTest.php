<?php

declare(strict_types=1);

use App\Models\ComprobantePago;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\MetodoPago;
use App\Models\NotificacionInterna;
use App\Models\Reclamacion;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
    $this->admin = User::factory()->create(['estado' => 'activo']);
    $this->admin->assignRole('admin');
});

it('expone la ruta pública /educacion/cursos/{slug} solo para cursos publicados y vigentes', function (): void {
    $curso = Curso::create([
        'codigo' => 'CUR-PUB',
        'nombre' => 'Excel Aplicado',
        'slug' => 'excel-aplicado',
        'descripcion' => 'Domina tablas dinámicas y reportes.',
        'modalidad' => 'virtual',
        'duracion_horas' => 24,
        'precio' => '180.00',
        'estado' => 'activo',
    ]);

    CursoPublicacion::create([
        'curso_id' => $curso->id,
        'publicado' => true,
        'titulo_publico' => 'Excel Aplicado a Gestión',
        'resumen' => 'Aprende Excel desde cero hasta dashboards.',
        'modalidad_publica' => 'virtual',
        'temario' => "Módulo 1: Fórmulas\nMódulo 2: Tablas dinámicas",
        'publicado_at' => now(),
    ]);

    Convocatoria::create([
        'curso_id' => $curso->id,
        'codigo' => 'ED-EX-01',
        'nombre' => 'Edición Enero',
        'modalidad' => 'virtual',
        'enlace_virtual_cifrado' => 'https://meet.google.com/secreto-no-exponer',
        'fecha_inicio' => now()->addWeek()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 10,
        'cupos_ocupados' => 2,
        'estado' => 'abierta',
    ]);

    $response = $this->get('/educacion/cursos/excel-aplicado')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Sitio/Educacion/CursoDetalle')
            ->where('curso.titulo', 'Excel Aplicado a Gestión')
            ->has('ediciones', 1)
        );

    expect($response->getContent())->not->toContain('secreto-no-exponer');
    $this->get('/educacion/cursos/curso-inexistente')->assertNotFound();
});

it('gestiona horarios y enlace virtual cifrado con revelación auditada', function (): void {
    $curso = Curso::create([
        'codigo' => 'CUR-VIR',
        'nombre' => 'Gestión Digital',
        'slug' => 'gestion-digital',
        'descripcion' => 'Curso completamente virtual.',
        'modalidad' => 'virtual',
        'duracion_horas' => 20,
        'precio' => '150.00',
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'curso_id' => $curso->id,
        'codigo' => 'ED-VIR-01',
        'nombre' => 'Edición Virtual',
        'modalidad' => 'virtual',
        'enlace_virtual_cifrado' => 'https://meet.google.com/abc-defg-hij',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 10,
        'cupos_ocupados' => 0,
        'estado' => 'abierta',
    ]);

    $this->actingAs($this->admin)
        ->put("/admin/convocatorias/{$conv->identificador}/horarios", [
            'horarios' => [
                ['dia' => 'lunes', 'hora_inicio' => '19:00', 'hora_fin' => '21:00'],
                ['dia' => 'miercoles', 'hora_inicio' => '19:00', 'hora_fin' => '21:00'],
            ],
        ])->assertRedirect();

    expect($conv->horarios()->count())->toBe(2);

    $this->actingAs($this->admin)
        ->getJson("/admin/convocatorias/{$conv->identificador}/enlace-virtual")
        ->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertJson(['enlace_virtual' => 'https://meet.google.com/abc-defg-hij']);

    $this->actingAs($this->admin)
        ->put("/admin/convocatorias/{$conv->identificador}/enlace-virtual", [
            'enlace_virtual' => 'https://zoom.us/j/123456789',
        ])->assertRedirect();

    expect($conv->fresh()?->enlace_virtual_cifrado)->toBe('https://zoom.us/j/123456789');
});

it('sube y sirve comprobantes privados de pago con cabeceras seguras', function (): void {
    Storage::fake('local');

    $est = Estudiante::create([
        'dni' => '75112233',
        'nombres' => 'Pedro',
        'apellidos' => 'Salas',
        'estado' => 'activo',
    ]);

    $curso = Curso::create([
        'codigo' => 'CUR-PAG',
        'nombre' => 'Contabilidad',
        'slug' => 'contabilidad',
        'descripcion' => 'Curso contable básico.',
        'modalidad' => 'presencial',
        'duracion_horas' => 16,
        'precio' => '200.00',
        'estado' => 'activo',
    ]);

    $conv = Convocatoria::create([
        'curso_id' => $curso->id,
        'codigo' => 'ED-PAG-01',
        'nombre' => 'Edición Contabilidad',
        'modalidad' => 'presencial',
        'fecha_inicio' => now()->toDateString(),
        'fecha_fin' => now()->addMonth()->toDateString(),
        'cupos_maximos' => 10,
        'cupos_ocupados' => 0,
        'estado' => 'abierta',
    ]);

    $this->actingAs($this->admin)->post('/admin/matriculas', [
        'estudiante_id' => $est->id,
        'curso_id' => $curso->id,
        'convocatoria_id' => $conv->id,
        'fecha_matricula' => now()->toDateString(),
    ])->assertRedirect();

    $matricula = Matricula::query()->firstOrFail();
    $obligacion = $matricula->obligacion;
    $metodo = MetodoPago::query()->where('requiere_comprobante', true)->first() ?? MetodoPago::query()->firstOrFail();

    $archivo = UploadedFile::fake()->create('voucher.pdf', 100, 'application/pdf');

    $this->actingAs($this->admin)->post("/admin/obligaciones/{$obligacion?->id}/pagos", [
        'metodo_pago_id' => $metodo->id,
        'monto' => '100.00',
        'referencia' => 'OP-998877',
        'fecha_pago' => now()->toDateString(),
        'confirmar_ahora' => true,
        'comprobante' => $archivo,
    ])->assertRedirect();

    $comprobante = ComprobantePago::query()->firstOrFail();
    Storage::disk('local')->assertExists($comprobante->ruta);

    $this->actingAs($this->admin)
        ->get("/admin/comprobantes/{$comprobante->id}")
        ->assertOk()
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('Cache-Control', 'no-store, private');
});

it('genera PDF de hoja de reclamación y marca todas las notificaciones como leídas', function (): void {
    $rec = Reclamacion::create([
        'codigo' => 'REC-2026-0001',
        'tipo' => 'reclamo',
        'consumidor_nombre' => 'Elena Díaz',
        'consumidor_documento_tipo' => 'DNI',
        'consumidor_documento' => '40998877',
        'consumidor_email' => 'elena@ejemplo.pe',
        'bien_tipo' => 'servicio',
        'monto_reclamado' => '120.00',
        'bien_descripcion' => 'Curso de prueba.',
        'detalle' => 'Detalle de prueba para PDF.',
        'pedido' => 'Pedido de prueba.',
        'estado' => 'recibida',
        'fecha_limite' => now()->addDays(15)->toDateString(),
        'ip_hash' => hash('sha256', '127.0.0.1'),
    ]);

    $this->actingAs($this->admin)
        ->get("/admin/reclamaciones/{$rec->identificador}/pdf")
        ->assertOk()
        ->assertHeader('Content-Type', 'application/pdf');

    NotificacionInterna::create([
        'tipo' => 'info',
        'titulo' => 'Aviso 1',
        'mensaje' => 'Mensaje 1',
        'audiencia' => 'todos',
    ]);

    $this->actingAs($this->admin)
        ->post('/admin/notificaciones/leer-todas')
        ->assertRedirect();

    $this->assertDatabaseHas('notificacion_lecturas', [
        'user_id' => $this->admin->id,
    ]);
});
