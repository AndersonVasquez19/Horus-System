<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('accion', 80)->index();
            $table->string('entidad', 80)->nullable()->index();
            $table->string('entidad_id', 64)->nullable();
            $table->string('descripcion', 500)->nullable();
            $table->json('metadatos')->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('notificaciones_internas', function (Blueprint $table): void {
            $table->id();
            $table->string('tipo', 40)->default('info'); // info | alerta | pago | matricula | reclamacion | certificado
            $table->string('titulo', 160);
            $table->text('mensaje');
            $table->string('enlace', 255)->nullable();
            $table->string('audiencia', 30)->default('todos'); // todos | admin | usuario
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('clave_unica', 120)->nullable()->unique();
            $table->timestamps();
        });

        Schema::create('notificacion_lecturas', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('notificacion_id')->constrained('notificaciones_internas')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamp('leida_at')->useCurrent();
            $table->unique(['notificacion_id', 'user_id']);
        });

        Schema::create('secuencias_codigo', function (Blueprint $table): void {
            $table->string('clave', 60)->primary();
            $table->unsignedInteger('anio');
            $table->unsignedInteger('correlativo')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('secuencias_codigo');
        Schema::dropIfExists('notificacion_lecturas');
        Schema::dropIfExists('notificaciones_internas');
        Schema::dropIfExists('audit_logs');
    }
};
