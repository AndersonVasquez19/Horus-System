<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('avisos_externos', function (Blueprint $table): void {
            $table->id();
            $table->uuid('identificador')->unique();
            $table->string('canal', 20); // email | whatsapp
            $table->string('tipo', 40); // matricula_bienvenida | certificado_emitido | certificado_anulado | reclamacion | recordatorio
            $table->string('destinatario', 160);
            $table->string('proveedor_id', 120)->nullable()->index(); // Resend message ID / Meta wamid
            $table->string('estado', 20)->default('pending')->index(); // pending | sent | delivered | bounced | failed | held
            $table->unsignedSmallInteger('intentos')->default(0);
            $table->string('motivo_estado', 120)->nullable();
            $table->text('payload_cifrado')->nullable();
            $table->string('idempotency_key', 64)->unique();
            $table->timestamp('enviado_at')->nullable();
            $table->timestamp('ultimo_evento_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('avisos_externos');
    }
};
