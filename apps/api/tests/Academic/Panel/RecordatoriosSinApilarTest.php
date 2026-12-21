<?php

declare(strict_types=1);

use App\Models\MensajeContacto;
use App\Models\NotificacionInterna;

/*
 * Informe de evaluación del 20/12/2026, falla 8: el recordatorio diario de mensajes sin atender creaba un aviso nuevo cada
 * mañana por el mismo asunto y la campana iba sumando. Ahora, mientras el aviso anterior siga sin leer, se actualiza
 * (cifras de hoy, arriba de la lista); uno ya leído no se toca y entonces sí se crea otro.
 */

function rsaMensajePendiente(string $correo): void
{
    $m = MensajeContacto::create(['nombre' => 'Visitante', 'correo' => $correo, 'asunto' => 'Cursos', 'mensaje' => 'Consulta',
        'estado' => MensajeContacto::ESTADO_NUEVO]);
    $m->forceFill(['created_at' => now()->subHours(30)])->save();
}

it('no apila el aviso de mensajes sin atender de un día a otro mientras no se lea', function (): void {
    $admin = $this->usuarioConRol('admin', 'rsa-admin@example.test');
    config(['recordatorios.internos_enabled' => true]);
    rsaMensajePendiente('v1@example.test');

    $avisos = fn () => NotificacionInterna::query()->where('user_id', $admin->id)->where('tipo', 'recordatorio_contacto');

    $this->artisan('horus:recordatorios-diarios')->assertSuccessful();
    expect($avisos()->count())->toBe(1)->and($avisos()->first()->titulo)->toContain('(1)');

    // Al día siguiente hay otro mensaje pendiente: se actualiza el mismo aviso, no se crea otro.
    $this->travel(1)->days();
    rsaMensajePendiente('v2@example.test');
    $this->artisan('horus:recordatorios-diarios')->assertSuccessful();
    expect($avisos()->count())->toBe(1)
        ->and($avisos()->first()->titulo)->toContain('(2)')
        ->and($avisos()->first()->created_at->isToday())->toBeTrue();

    // Ya leído, el siguiente día sí deja un aviso nuevo (el asunto sigue pendiente) y el leído queda intacto.
    $avisos()->update(['leida' => true]);
    $this->travel(1)->days();
    $this->artisan('horus:recordatorios-diarios')->assertSuccessful();
    expect($avisos()->count())->toBe(2)
        ->and($avisos()->where('leida', false)->count())->toBe(1);
});
