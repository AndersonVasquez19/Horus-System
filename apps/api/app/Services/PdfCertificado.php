<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Certificado;
use App\Support\ConfiguracionSistema;
use App\Support\HoraLocal;
use App\Support\UrlWeb;
use Barryvdh\DomPDF\Facade\Pdf;
use chillerlan\QRCode\QRCode;

/**
 * Diploma PDF de un certificado (vigente o anulado, con su sello). Lo usan la descarga del panel y el adjunto de los correos,
 * para que ambos entreguen exactamente el mismo documento.
 */
final class PdfCertificado
{
    public function contenido(Certificado $certificado): string
    {
        $certificado->loadMissing(['estudiante', 'curso', 'convocatoria']);

        // El QR apunta a la página pública de verificación; sin `HORUS_WEB_URL` válida conserva el texto anterior.
        $urlVerificacion = UrlWeb::ruta('/verificar/'.$certificado->codigo);
        $qrPayload = str_starts_with($urlVerificacion, 'http')
            ? $urlVerificacion
            : sprintf('HORUS-CERT|%s|%s', $certificado->codigo, $certificado->estado->value);

        return Pdf::loadView('pdf.certificado', [
            'certificado' => $certificado,
            'empresa' => ConfiguracionSistema::nombreEmpresa(),
            'qrDataUri' => (new QRCode)->render($qrPayload),
            'fechaGeneracion' => HoraLocal::ahora()->format('d/m/Y H:i'),
        ])->setPaper('a4', 'landscape')->output();
    }

    public function nombreArchivo(Certificado $certificado): string
    {
        return "certificado-{$certificado->codigo}.pdf";
    }
}
