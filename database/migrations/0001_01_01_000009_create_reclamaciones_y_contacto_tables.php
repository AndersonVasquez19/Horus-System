<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reclamaciones', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->string('codigo', 30)->unique();
            $table->string('tipo', 20); // reclamo | queja
            $table->string('consumidor_nombre', 160);
            $table->string('consumidor_documento_tipo', 15)->default('DNI');
            $table->string('consumidor_documento', 20);
            $table->string('consumidor_email', 160);
            $table->string('consumidor_telefono', 25)->nullable();
            $table->string('consumidor_direccion', 255)->nullable();
            $table->boolean('es_menor')->default(false);
            $table->string('apoderado_nombre', 160)->nullable();
            $table->string('bien_tipo', 20); // producto | servicio
            $table->decimal('monto_reclamado', 12, 2)->nullable();
            $table->text('bien_descripcion');
            $table->text('detalle');
            $table->text('pedido');
            $table->string('estado', 20)->default('recibida')->index(); // recibida | en_revision | respondida | cerrada
            $table->text('respuesta')->nullable();
            $table->foreignId('asignado_a')->nullable()->constrained('users')->nullOnDelete();
            $table->date('fecha_limite');
            $table->timestamp('respondida_at')->nullable();
            $table->string('ip_hash', 64)->nullable();
            $table->timestamps();
        });

        Schema::create('reclamacion_historial', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reclamacion_id')->constrained('reclamaciones')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('accion', 40);
            $table->text('nota')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('mensajes_contacto', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->string('nombre', 120);
            $table->string('email', 160);
            $table->string('telefono', 25)->nullable();
            $table->string('asunto', 160);
            $table->text('mensaje');
            $table->string('estado', 20)->default('nuevo')->index(); // nuevo | atendido
            $table->foreignId('atendido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('atendido_at')->nullable();
            $table->string('nota_atencion', 255)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mensajes_contacto');
        Schema::dropIfExists('reclamacion_historial');
        Schema::dropIfExists('reclamaciones');
    }
};
