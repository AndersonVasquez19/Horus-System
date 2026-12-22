<?php

use App\Http\Controllers\Api\V1\PanelApiController;
use App\Http\Controllers\Webhooks\ResendWebhookController;
use App\Http\Middleware\EnsureStaffRole;
use Illuminate\Support\Facades\Route;

// Micro-endpoints JSON protegidos con Sanctum (cookies HttpOnly stateful) para TanStack Vue Query.
Route::prefix('v1')
    ->middleware(['auth:sanctum', EnsureStaffRole::class])
    ->name('api.v1.')
    ->group(function (): void {
        Route::get('/busqueda', [PanelApiController::class, 'busqueda'])
            ->middleware('throttle:api-busqueda')->name('busqueda');
        Route::post('/consultas/dni', [PanelApiController::class, 'consultarDni'])
            ->middleware('throttle:consulta-dni')->name('consultas.dni');
        Route::get('/notificaciones/recientes', [PanelApiController::class, 'notificacionesRecientes'])
            ->name('notificaciones.recientes');
        Route::get('/opciones/estudiantes', [PanelApiController::class, 'opcionesEstudiantes'])
            ->name('opciones.estudiantes');
        Route::get('/opciones/cursos', [PanelApiController::class, 'opcionesCursos'])
            ->name('opciones.cursos');
    });

// Webhook firmado de Resend (Svix HMAC).
Route::post('/webhooks/resend', ResendWebhookController::class)
    ->middleware('throttle:60,1')
    ->name('api.webhooks.resend');
