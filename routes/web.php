<?php

use App\Http\Controllers\Sitio\SitioController;
use App\Http\Controllers\Sitio\VerificacionController;
use Illuminate\Support\Facades\Route;

// Web pública rediseñada en Vue 3 + Inertia (sin páginas de tecnologías ni chatbot).
Route::name('sitio.')->group(function (): void {
    Route::get('/', [SitioController::class, 'inicio'])->name('inicio');
    Route::get('/quienes-somos', [SitioController::class, 'quienesSomos'])->name('quienes-somos');
    Route::get('/galeria', [SitioController::class, 'galeria'])->name('galeria');
    Route::get('/contactos', [SitioController::class, 'contactos'])->name('contactos');
    Route::post('/contactos', [SitioController::class, 'enviarContacto'])
        ->middleware('throttle:contacto-publico')
        ->name('contactos.enviar');

    Route::prefix('educacion')->name('educacion.')->group(function (): void {
        Route::get('/cursos', [SitioController::class, 'cursos'])->name('cursos');
        Route::get('/cursos/{slug}', [SitioController::class, 'cursoDetalle'])
            ->where('slug', '[A-Za-z0-9-]{2,180}')
            ->name('cursos.detalle');
        Route::get('/capacitaciones', [SitioController::class, 'capacitaciones'])->name('capacitaciones');
        Route::get('/asesoramiento', [SitioController::class, 'asesoramiento'])->name('asesoramiento');
    });

    Route::get('/edicion/{codigo}', [SitioController::class, 'edicion'])
        ->where('codigo', '[A-Za-z0-9_-]{3,40}')
        ->name('edicion');

    Route::prefix('legales')->name('legales.')->group(function (): void {
        Route::get('/preguntas-frecuentes', [SitioController::class, 'preguntasFrecuentes'])->name('faq');
        Route::get('/libro-reclamaciones', [SitioController::class, 'libroReclamaciones'])->name('reclamaciones');
        Route::post('/libro-reclamaciones', [SitioController::class, 'enviarReclamacion'])
            ->middleware('throttle:reclamaciones-publico')
            ->name('reclamaciones.enviar');
        Route::get('/politicas-privacidad', [SitioController::class, 'politicasPrivacidad'])->name('privacidad');
        Route::get('/politicas-devolucion', [SitioController::class, 'politicasDevolucion'])->name('devolucion');
        Route::get('/politicas-cookies', [SitioController::class, 'politicasCookies'])->name('cookies');
    });
});

// Verificación pública de certificados por QR.
Route::get('/verificar/{codigo}', [VerificacionController::class, 'show'])
    ->where('codigo', '[A-Za-z0-9-]{4,32}')
    ->name('verificacion.certificado');
