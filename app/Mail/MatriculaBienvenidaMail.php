<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Matricula;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class MatriculaBienvenidaMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public readonly Matricula $matricula) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Matrícula registrada · {$this->matricula->codigo}");
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.matricula-welcome',
            with: ['matricula' => $this->matricula->loadMissing(['estudiante', 'curso', 'convocatoria'])],
        );
    }
}
