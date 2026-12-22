<?php

use App\Http\Controllers\Panel;
use App\Http\Middleware\EnsureStaffRole;
use Illuminate\Support\Facades\Route;

// Acceso (login, registro público, recuperación de contraseña).
Route::middleware('guest')->group(function (): void {
    Route::get('/login', [Panel\AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [Panel\AuthController::class, 'login'])->middleware('throttle:login');

    Route::get('/registro', [Panel\AuthController::class, 'showRegistro'])->name('registro');
    Route::post('/registro', [Panel\AuthController::class, 'registrar'])->middleware('throttle:register');

    Route::get('/recuperar-contrasena', [Panel\AuthController::class, 'showRecuperar'])->name('password.request');
    Route::post('/recuperar-contrasena', [Panel\AuthController::class, 'solicitarRecuperacion'])
        ->middleware('throttle:password-recovery')
        ->name('password.email');

    Route::get('/restablecer-contrasena/{token}', [Panel\AuthController::class, 'showRestablecer'])->name('password.reset');
    Route::post('/restablecer-contrasena', [Panel\AuthController::class, 'restablecer'])
        ->middleware('throttle:password-recovery')
        ->name('password.update');
});

Route::post('/logout', [Panel\AuthController::class, 'logout'])
    ->middleware('auth')
    ->name('logout');

// Panel administrativo (cookies HttpOnly + CSRF + roles de personal + permisos Spatie).
Route::middleware(['auth', EnsureStaffRole::class])
    ->prefix('admin')
    ->name('admin.')
    ->group(function (): void {
        Route::get('/', Panel\TableroController::class)->name('tablero');

        // Estudiantes
        Route::get('/estudiantes', [Panel\EstudianteController::class, 'index'])->name('estudiantes.index');
        Route::get('/estudiantes/exportar', [Panel\EstudianteController::class, 'exportar'])
            ->middleware('throttle:panel-export')->name('estudiantes.exportar');
        Route::get('/estudiantes/{estudiante}', [Panel\EstudianteController::class, 'show'])
            ->whereNumber('estudiante')->name('estudiantes.show');
        Route::post('/estudiantes', [Panel\EstudianteController::class, 'store'])
            ->middleware('throttle:panel-write')->name('estudiantes.store');
        Route::put('/estudiantes/{estudiante}', [Panel\EstudianteController::class, 'update'])
            ->whereNumber('estudiante')->middleware('throttle:panel-write')->name('estudiantes.update');
        Route::delete('/estudiantes/{estudiante}', [Panel\EstudianteController::class, 'destroy'])
            ->whereNumber('estudiante')->middleware('throttle:panel-write')->name('estudiantes.destroy');

        // Cursos y publicación editorial
        Route::get('/cursos', [Panel\CursoController::class, 'index'])->name('cursos.index');
        Route::get('/cursos/{curso}', [Panel\CursoController::class, 'show'])
            ->whereNumber('curso')->name('cursos.show');
        Route::post('/cursos', [Panel\CursoController::class, 'store'])
            ->middleware('throttle:panel-write')->name('cursos.store');
        Route::put('/cursos/{curso}', [Panel\CursoController::class, 'update'])
            ->whereNumber('curso')->middleware('throttle:panel-write')->name('cursos.update');
        Route::delete('/cursos/{curso}', [Panel\CursoController::class, 'destroy'])
            ->whereNumber('curso')->middleware('throttle:panel-write')->name('cursos.destroy');
        Route::post('/cursos/{curso}/publicacion', [Panel\CursoController::class, 'guardarPublicacion'])
            ->whereNumber('curso')->middleware('throttle:panel-write')->name('cursos.publicacion');

        // Convocatorias / Ediciones
        Route::get('/convocatorias', [Panel\ConvocatoriaController::class, 'index'])->name('convocatorias.index');
        Route::get('/convocatorias/{identificador}', [Panel\ConvocatoriaController::class, 'show'])
            ->whereUuid('identificador')->name('convocatorias.show');
        Route::post('/convocatorias', [Panel\ConvocatoriaController::class, 'store'])
            ->middleware('throttle:panel-write')->name('convocatorias.store');
        Route::post('/convocatorias/{identificador}/estado', [Panel\ConvocatoriaController::class, 'updateEstado'])
            ->whereUuid('identificador')->middleware('throttle:panel-write')->name('convocatorias.estado');
        Route::put('/convocatorias/{identificador}/horarios', [Panel\ConvocatoriaController::class, 'guardarHorarios'])
            ->whereUuid('identificador')->middleware('throttle:panel-write')->name('convocatorias.horarios');
        Route::get('/convocatorias/{identificador}/enlace-virtual', [Panel\ConvocatoriaController::class, 'enlaceVirtual'])
            ->whereUuid('identificador')->name('convocatorias.enlace-virtual');
        Route::put('/convocatorias/{identificador}/enlace-virtual', [Panel\ConvocatoriaController::class, 'actualizarEnlaceVirtual'])
            ->whereUuid('identificador')->middleware('throttle:panel-write')->name('convocatorias.enlace-virtual.update');

        // Matrículas
        Route::get('/matriculas', [Panel\MatriculaController::class, 'index'])->name('matriculas.index');
        Route::get('/matriculas/exportar', [Panel\MatriculaController::class, 'exportar'])
            ->middleware('throttle:panel-export')->name('matriculas.exportar');
        Route::get('/matriculas/{matricula}', [Panel\MatriculaController::class, 'show'])
            ->whereNumber('matricula')->name('matriculas.show');
        Route::get('/matriculas/{matricula}/constancia', [Panel\MatriculaController::class, 'constanciaPdf'])
            ->whereNumber('matricula')->middleware('throttle:panel-export')->name('matriculas.constancia');
        Route::post('/matriculas', [Panel\MatriculaController::class, 'store'])
            ->middleware('throttle:panel-write')->name('matriculas.store');
        Route::post('/matriculas/{matricula}/anular', [Panel\MatriculaController::class, 'anular'])
            ->whereNumber('matricula')->middleware('throttle:panel-write')->name('matriculas.anular');

        // Finanzas / Pagos (libro inmutable)
        Route::post('/obligaciones/{obligacion}/pagos', [Panel\PagoController::class, 'registrar'])
            ->whereNumber('obligacion')->middleware('throttle:panel-write')->name('pagos.registrar');
        Route::get('/obligaciones/{obligacion}/recibo', [Panel\PagoController::class, 'reciboPdf'])
            ->whereNumber('obligacion')->middleware('throttle:panel-export')->name('pagos.recibo');
        Route::get('/comprobantes/{comprobante}', [Panel\PagoController::class, 'verComprobante'])
            ->whereNumber('comprobante')->name('comprobantes.ver');
        Route::middleware('throttle:pagos-resolver')->group(function (): void {
            Route::post('/transacciones/{transaccion}/confirmar', [Panel\PagoController::class, 'confirmar'])
                ->whereNumber('transaccion')->name('pagos.confirmar');
            Route::post('/transacciones/{transaccion}/rechazar', [Panel\PagoController::class, 'rechazar'])
                ->whereNumber('transaccion')->name('pagos.rechazar');
            Route::post('/transacciones/{transaccion}/reversar', [Panel\PagoController::class, 'reversar'])
                ->whereNumber('transaccion')->name('pagos.reversar');
        });

        // Certificados
        Route::get('/certificados', [Panel\CertificadoController::class, 'index'])->name('certificados.index');
        Route::get('/certificados/{certificado}/pdf', [Panel\CertificadoController::class, 'pdf'])
            ->whereUuid('certificado')->middleware('throttle:panel-export')->name('certificados.pdf');
        Route::post('/matriculas/{matricula}/certificado', [Panel\CertificadoController::class, 'emitir'])
            ->whereNumber('matricula')->middleware('throttle:panel-write')->name('certificados.emitir');
        Route::post('/certificados/{certificado}/anular', [Panel\CertificadoController::class, 'anular'])
            ->whereUuid('certificado')->middleware('throttle:panel-write')->name('certificados.anular');

        // Reportes
        Route::get('/reportes', [Panel\ReporteController::class, 'index'])->name('reportes.index');
        Route::get('/reportes/excel', [Panel\ReporteController::class, 'exportarExcel'])
            ->middleware('throttle:panel-export')->name('reportes.excel');
        Route::get('/reportes/pdf', [Panel\ReporteController::class, 'exportarPdf'])
            ->middleware('throttle:panel-export')->name('reportes.pdf');

        // Libro de Reclamaciones y Mensajes de Contacto
        Route::get('/reclamaciones', [Panel\ReclamacionController::class, 'index'])->name('reclamaciones.index');
        Route::get('/reclamaciones/{identificador}', [Panel\ReclamacionController::class, 'show'])
            ->whereUuid('identificador')->name('reclamaciones.show');
        Route::get('/reclamaciones/{identificador}/pdf', [Panel\ReclamacionController::class, 'pdf'])
            ->whereUuid('identificador')->middleware('throttle:panel-export')->name('reclamaciones.pdf');
        Route::post('/reclamaciones/{identificador}/responder', [Panel\ReclamacionController::class, 'responder'])
            ->whereUuid('identificador')->middleware('throttle:panel-write')->name('reclamaciones.responder');
        Route::get('/mensajes', [Panel\ReclamacionController::class, 'mensajes'])->name('mensajes.index');
        Route::post('/mensajes/{identificador}/atender', [Panel\ReclamacionController::class, 'atenderMensaje'])
            ->whereUuid('identificador')->middleware('throttle:panel-write')->name('mensajes.atender');

        // Usuarios, Roles, Auditoría, Notificaciones y Perfil
        Route::get('/usuarios', [Panel\UsuarioController::class, 'index'])->name('usuarios.index');
        Route::post('/usuarios', [Panel\UsuarioController::class, 'store'])
            ->middleware('throttle:panel-write')->name('usuarios.store');
        Route::put('/usuarios/{user}', [Panel\UsuarioController::class, 'update'])
            ->whereNumber('user')->middleware('throttle:panel-write')->name('usuarios.update');
        Route::delete('/usuarios/{user}', [Panel\UsuarioController::class, 'destroy'])
            ->whereNumber('user')->middleware('throttle:panel-write')->name('usuarios.destroy');

        Route::get('/roles', [Panel\RolController::class, 'index'])->name('roles.index');
        Route::put('/roles/{role}', [Panel\RolController::class, 'update'])
            ->whereNumber('role')->middleware('throttle:panel-write')->name('roles.update');

        Route::get('/auditoria', [Panel\AuditoriaController::class, 'index'])->name('auditoria.index');

        Route::get('/notificaciones', [Panel\NotificacionController::class, 'index'])->name('notificaciones.index');
        Route::post('/notificaciones/leer-todas', [Panel\NotificacionController::class, 'marcarTodasLeidas'])->name('notificaciones.leer-todas');
        Route::post('/notificaciones/{notificacion}/leida', [Panel\NotificacionController::class, 'marcarLeida'])
            ->whereNumber('notificacion')->name('notificaciones.leida');

        Route::get('/perfil', [Panel\PerfilController::class, 'show'])->name('perfil.show');
        Route::put('/perfil', [Panel\PerfilController::class, 'update'])
            ->middleware('throttle:panel-write')->name('perfil.update');
    });
