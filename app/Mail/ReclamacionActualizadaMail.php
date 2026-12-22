<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Reclamacion;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class ReclamacionActualizadaMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly Reclamacion $reclamacion,
        public readonly bool $esAcuse = false,
    ) {}

    public function envelope(): Envelope
    {
        $prefijo = $this->esAcuse ? 'Recepción de hoja' : 'Respuesta a hoja';

        return new Envelope(subject: "{$prefijo} {$this->reclamacion->codigo}");
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.reclamacion',
            with: [
                'reclamacion' => $this->reclamacion,
                'esAcuse' => $this->esAcuse,
            ],
        );
    }
}
