<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * Aviso al estudiante de que su certificado fue anulado, con el PDF anulado (sello «ANULADO») adjunto.
 * Por decisión del propietario no incluye el motivo de la anulación: es información interna.
 */
class CertificadoAnuladoMail extends Mailable
{
    public function __construct(
        public string $studentName,
        public string $courseName,
        public string $codigo,
        public ?string $pdf = null,
        public string $nombreAdjunto = 'certificado-anulado.pdf',
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Tu certificado de Horus Group fue anulado');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.certificado-anulado', text: 'emails.certificado-anulado-text');
    }

    /** @return list<Attachment> */
    public function attachments(): array
    {
        $pdf = $this->pdf;

        return $pdf === null ? [] : [Attachment::fromData(fn (): string => $pdf, $this->nombreAdjunto)->withMime('application/pdf')];
    }
}
