<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Certificado;
use App\Support\QrGenerator;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class CertificadoEmitidoMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public readonly Certificado $certificado) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Certificado emitido · {$this->certificado->codigo}");
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.certificado-emitido',
            with: [
                'certificado' => $this->certificado,
                'verificacionUrl' => route('verificacion.certificado', ['codigo' => $this->certificado->codigo]),
            ],
        );
    }

    /** @return list<Attachment> */
    public function attachments(): array
    {
        $qrUrl = route('verificacion.certificado', ['codigo' => $this->certificado->codigo]);
        $pdfData = Pdf::loadView('pdf.certificado', [
            'certificado' => $this->certificado,
            'qrDataUri' => QrGenerator::svgDataUri($qrUrl),
            'verificacionUrl' => $qrUrl,
            'empresa' => config('academico.empresa'),
        ])->setPaper('a4', 'landscape')->output();

        return [
            Attachment::fromData(fn (): string => $pdfData, "certificado-{$this->certificado->codigo}.pdf")
                ->withMime('application/pdf'),
        ];
    }
}
