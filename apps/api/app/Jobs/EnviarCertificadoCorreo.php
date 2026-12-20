<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Services\CorreoCertificados;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/** Envía el correo de un certificado (emisión o anulación) por la cola. Lleva solo el ID y el tipo: ningún dato personal se serializa. */
class EnviarCertificadoCorreo implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 60;

    public int $tries = 4;

    public int $uniqueFor = 120;

    public function __construct(public int $certificadoId, public string $tipo = CorreoCertificados::EMITIDO) {}

    public function uniqueId(): string
    {
        return 'certificado-correo-'.$this->tipo.'-'.$this->certificadoId;
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [60, 300, 900];
    }

    public function handle(CorreoCertificados $servicio): void
    {
        $servicio->enviar($this->certificadoId, $this->tipo);
    }

    public function failed(Throwable $e): void
    {
        // Ni el mensaje ni la traza: pueden contener la dirección del estudiante o credenciales del proveedor.
        app(CorreoCertificados::class)->marcarFallo($this->certificadoId, $this->tipo);
    }
}
