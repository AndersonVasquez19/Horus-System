<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Mail\CertificadoAnuladoMail;
use App\Mail\CertificadoEmitidoMail;
use App\Mail\MatriculaBienvenidaMail;
use App\Mail\ReclamacionActualizadaMail;
use App\Models\AvisoExterno;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Models\Reclamacion;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

final class EnviarCorreoAvisoJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [30, 120, 300];

    public function __construct(
        public readonly string $tipo,
        public readonly string $destinatario,
        public readonly string $entidadId,
        public readonly string $idempotencyKey,
        public readonly bool $esAcuse = false,
    ) {}

    public function handle(): void
    {
        if (! $this->estaHabilitado()) {
            return;
        }

        $aviso = AvisoExterno::query()->firstOrCreate(
            ['idempotency_key' => $this->idempotencyKey],
            [
                'canal' => 'email',
                'tipo' => $this->tipo,
                'destinatario' => $this->destinatario,
                'estado' => 'pendiente',
                'intentos' => 0,
            ]
        );

        if (in_array($aviso->estado, ['sent', 'delivered'], true)) {
            return;
        }

        $mailable = $this->construirMailable();
        if ($mailable === null) {
            $aviso->update(['estado' => 'failed', 'motivo_estado' => 'Entidad no encontrada.']);

            return;
        }

        $aviso->increment('intentos');

        try {
            $sent = Mail::to($this->destinatario)->send($mailable);
            $proveedorId = $sent?->getMessageId();

            $aviso->update([
                'estado' => 'sent',
                'proveedor_id' => $proveedorId !== '' ? $proveedorId : null,
                'enviado_at' => now(),
                'ultimo_evento_at' => now(),
                'motivo_estado' => null,
            ]);
        } catch (Throwable $e) {
            Log::warning('aviso.correo_fallido', ['tipo' => $this->tipo, 'aviso_id' => $aviso->identificador]);
            $aviso->update([
                'estado' => 'failed',
                'motivo_estado' => mb_substr($e->getMessage(), 0, 200),
                'ultimo_evento_at' => now(),
            ]);

            throw $e;
        }
    }

    private function estaHabilitado(): bool
    {
        return match ($this->tipo) {
            'matricula_bienvenida' => (bool) config('academico.matricula_mail_enabled', false),
            'certificado_emitido', 'certificado_anulado' => (bool) config('academico.certificado_mail_enabled', false),
            'reclamacion_acuse', 'reclamacion_respuesta' => (bool) config('reclamaciones.mail_enabled', false),
            default => false,
        };
    }

    private function construirMailable(): ?Mailable
    {
        return match ($this->tipo) {
            'matricula_bienvenida' => ($m = Matricula::find((int) $this->entidadId)) ? new MatriculaBienvenidaMail($m) : null,
            'certificado_emitido' => ($c = Certificado::find($this->entidadId)) ? new CertificadoEmitidoMail($c) : null,
            'certificado_anulado' => ($c = Certificado::find($this->entidadId)) ? new CertificadoAnuladoMail($c) : null,
            'reclamacion_acuse', 'reclamacion_respuesta' => ($r = Reclamacion::where('identificador', $this->entidadId)->first())
                ? new ReclamacionActualizadaMail($r, $this->esAcuse)
                : null,
            default => null,
        };
    }
}
