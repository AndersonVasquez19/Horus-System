<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cursos', function (Blueprint $table): void {
            $table->id();
            $table->string('codigo', 30)->unique();
            $table->string('nombre', 160);
            $table->string('slug', 180)->unique();
            $table->text('descripcion');
            $table->string('modalidad', 20)->default('virtual'); // presencial | virtual | semipresencial
            $table->unsignedInteger('duracion_horas');
            $table->decimal('precio', 10, 2)->default(0);
            $table->text('grupo_whatsapp_url')->nullable();
            $table->string('estado', 20)->default('activo')->index(); // activo | inactivo
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('curso_publicaciones', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('curso_id')->unique()->constrained('cursos')->cascadeOnDelete();
            $table->boolean('publicado')->default(false)->index();
            $table->string('titulo_publico', 160);
            $table->string('resumen', 400);
            $table->text('descripcion_publica')->nullable();
            $table->string('modalidad_publica', 20)->default('virtual');
            $table->string('duracion_texto', 80)->nullable();
            $table->string('inicio_texto', 80)->nullable();
            $table->string('horario_texto', 160)->nullable();
            $table->string('certificacion_texto', 200)->nullable();
            $table->text('temario')->nullable();
            $table->string('imagen_ruta', 255)->nullable();
            $table->date('vigente_desde')->nullable();
            $table->date('vigente_hasta')->nullable();
            $table->foreignId('publicado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('publicado_at')->nullable();
            $table->timestamps();
        });

        Schema::create('convocatorias', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->foreignId('curso_id')->constrained('cursos')->restrictOnDelete();
            $table->string('codigo', 40)->unique();
            $table->string('nombre', 160);
            $table->string('modalidad', 20)->default('virtual'); // presencial | virtual
            $table->text('enlace_virtual_cifrado')->nullable();
            $table->date('fecha_inicio');
            $table->date('fecha_fin');
            $table->unsignedInteger('cupos_maximos')->default(10);
            $table->unsignedInteger('cupos_ocupados')->default(0);
            $table->string('estado', 20)->default('borrador')->index(); // borrador | abierta | en_curso | finalizada | cancelada
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('convocatoria_horarios', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('convocatoria_id')->constrained('convocatorias')->cascadeOnDelete();
            $table->string('dia', 15); // lunes..domingo
            $table->time('hora_inicio');
            $table->time('hora_fin');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('convocatoria_horarios');
        Schema::dropIfExists('convocatorias');
        Schema::dropIfExists('curso_publicaciones');
        Schema::dropIfExists('cursos');
    }
};
