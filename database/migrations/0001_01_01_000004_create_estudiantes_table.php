<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('estudiantes', function (Blueprint $table): void {
            $table->id();
            $table->string('dni', 8)->unique();
            $table->string('nombres', 120);
            $table->string('apellidos', 120);
            $table->string('email', 160)->nullable()->index();
            $table->string('telefono', 25)->nullable();
            $table->string('direccion', 255)->nullable();
            $table->date('fecha_nacimiento')->nullable();
            $table->string('estado', 20)->default('activo')->index(); // activo | inactivo
            $table->string('reniec_estado', 20)->nullable(); // verificado | manual
            $table->foreignId('user_id')->nullable()->unique()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('estudiantes');
    }
};
