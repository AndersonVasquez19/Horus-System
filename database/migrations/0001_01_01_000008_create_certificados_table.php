<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('certificados', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('codigo', 32)->unique();
            $table->foreignId('matricula_id')->constrained('matriculas')->restrictOnDelete();
            $table->foreignId('estudiante_id')->constrained('estudiantes')->restrictOnDelete();
            $table->foreignId('curso_id')->constrained('cursos')->restrictOnDelete();
            $table->string('estudiante_nombre', 240);
            $table->string('estudiante_dni', 8);
            $table->string('curso_nombre', 160);
            $table->unsignedInteger('duracion_horas');
            $table->date('fecha_emision');
            $table->string('estado', 20)->default('emitido')->index(); // emitido | anulado
            $table->string('motivo_anulacion', 255)->nullable();
            $table->timestamp('anulado_at')->nullable();
            $table->timestamp('correo_enviado_at')->nullable();
            $table->timestamp('correo_anulacion_at')->nullable();
            $table->foreignId('emitido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('anulado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('certificados');
    }
};
