<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Certificado;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class CertificadoAnuladoMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public readonly Certificado $certificado) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Certificado anulado · {$this->certificado->codigo}");
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.certificado-anulado',
            with: ['certificado' => $this->certificado],
        );
    }
}
