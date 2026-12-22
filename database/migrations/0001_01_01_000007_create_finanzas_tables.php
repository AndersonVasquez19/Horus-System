<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('metodos_pago', function (Blueprint $table): void {
            $table->id();
            $table->string('codigo', 30)->unique();
            $table->string('nombre', 80);
            $table->boolean('requiere_referencia')->default(true);
            $table->boolean('requiere_comprobante')->default(false);
            $table->boolean('activo')->default(true);
            $table->unsignedInteger('orden')->default(0);
            $table->timestamps();
        });

        Schema::create('obligaciones_pago', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->foreignId('matricula_id')->unique()->constrained('matriculas')->cascadeOnDelete();
            $table->string('concepto', 160);
            $table->string('moneda', 3)->default('PEN');
            $table->decimal('monto_total', 12, 2);
            $table->decimal('monto_pagado', 12, 2)->default(0);
            $table->decimal('saldo_pendiente', 12, 2);
            $table->date('fecha_vencimiento')->nullable();
            $table->string('estado', 20)->default('pendiente')->index(); // pendiente | parcial | pagada | anulada
            $table->timestamps();
        });

        Schema::create('cuotas_obligacion', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('obligacion_id')->constrained('obligaciones_pago')->cascadeOnDelete();
            $table->unsignedSmallInteger('numero');
            $table->decimal('monto', 12, 2);
            $table->decimal('monto_pagado', 12, 2)->default(0);
            $table->date('fecha_vencimiento');
            $table->string('estado', 20)->default('pendiente'); // pendiente | parcial | pagada | anulada
            $table->timestamps();
            $table->unique(['obligacion_id', 'numero']);
        });

        Schema::create('transacciones_pago', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->foreignId('obligacion_id')->constrained('obligaciones_pago')->cascadeOnDelete();
            $table->foreignId('metodo_pago_id')->constrained('metodos_pago')->restrictOnDelete();
            $table->string('tipo', 20)->default('pago'); // pago | reverso
            $table->foreignId('reversa_de_id')->nullable()->constrained('transacciones_pago')->restrictOnDelete();
            $table->decimal('monto', 12, 2);
            $table->string('referencia', 80)->nullable()->index();
            $table->date('fecha_pago');
            $table->string('estado', 20)->default('pendiente')->index(); // pendiente | confirmado | rechazado | reversado
            $table->text('observacion')->nullable();
            $table->string('motivo_rechazo', 255)->nullable();
            $table->foreignId('registrado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('resuelto_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resuelto_at')->nullable();
            $table->timestamps();
        });

        Schema::create('comprobantes_pago', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('transaccion_id')->constrained('transacciones_pago')->cascadeOnDelete();
            $table->string('ruta', 255);
            $table->string('nombre_original', 160);
            $table->string('mime', 80);
            $table->unsignedInteger('tamano');
            $table->string('hash_sha256', 64);
            $table->foreignId('subido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('comprobantes_pago');
        Schema::dropIfExists('transacciones_pago');
        Schema::dropIfExists('cuotas_obligacion');
        Schema::dropIfExists('obligaciones_pago');
        Schema::dropIfExists('metodos_pago');
    }
};
