<?php

declare(strict_types=1);

namespace App\Mail;

use App\Jobs\EnviarReclamacionCorreo;
use App\Support\HojaReclamacion;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Symfony\Component\Mime\Email;

/**
 * Correo del Libro de Reclamaciones. Envía EXACTAMENTE el asunto y cuerpo recibidos (para el consumidor, los
 * guardados en `reclamacion_envios`: la constancia de lo remitido). La parte de texto plano es idéntica al cuerpo;
 * la HTML presenta ese mismo texto con la marca de Horus (`emails.reclamacion`): la hoja se lee de vuelta con
 * {@see HojaReclamacion::leer()} y se muestra por secciones, y la respuesta o propuesta, por párrafos. Nada se toma
 * de la reclamación actual: lo que se ve es lo remitido.
 * No se encola por sí mismo: lo envían el job {@see EnviarReclamacionCorreo} y el aviso a la empresa.
 *
 * `responderA` existe porque el dominio remitente no recibe correo: sin él, las respuestas se perderían.
 * `tipo` es el de `reclamacion_envios` (`copia_hoja`, `respuesta`, `propuesta`) o `aviso_empresa`.
 */
class ReclamacionMail extends Mailable
{
    public function __construct(
        private readonly string $asunto,
        private readonly string $texto,
        private readonly ?string $responderA = null,
        private readonly string $tipo = 'mensaje',
    ) {
        $this->withSymfonyMessage(fn (Email $mensaje) => $mensaje->text($this->texto));
    }

    public function envelope(): Envelope
    {
        return new Envelope(replyTo: $this->responderA === null ? [] : [new Address($this->responderA)], subject: $this->asunto);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.reclamacion', with: [
            'asunto' => $this->asunto,
            'texto' => $this->texto,
            'tipo' => $this->tipo,
            'hoja' => HojaReclamacion::leer($this->texto),
            'puedeResponder' => $this->responderA !== null,
        ]);
    }
}
