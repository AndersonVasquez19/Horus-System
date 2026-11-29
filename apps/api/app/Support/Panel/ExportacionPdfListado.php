<?php

declare(strict_types=1);

namespace App\Support\Panel;

use App\Models\AuditLog;
use App\Support\HoraLocal;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;

/**
 * Generación reutilizable de reportes PDF Booktabs con logo Horus, acotamiento y auditoría.
 */
final class ExportacionPdfListado
{
    public const MAX_FILAS = 500;

    /**
     * @param  list<string>  $cabeceras
     * @param  list<list<string|int|float|null>>  $filas
     * @param  list<'left'|'center'|'right'>  $alineaciones
     * @param  array<string, string>  $kpis
     * @param  array<string, string>  $metadatos
     * @param  list<string>  $filaTotales
     * @param  class-string|null  $modeloAuditoria
     * @param  array<string, mixed>  $contextoAuditoria
     */
    public static function responder(
        string $prefijoArchivo,
        string $titulo,
        string $subtitulo,
        array $cabeceras,
        array $filas,
        array $alineaciones,
        string $accionAuditoria,
        ?string $modeloAuditoria,
        ?int $modeloId,
        ?int $actor,
        array $contextoAuditoria = [],
        array $kpis = [],
        array $metadatos = [],
        ?int $indiceEstado = null,
        array $filaTotales = [],
        string $orientacion = 'a4 landscape',
        ?int $totalReal = null,
        string $textoVacio = 'No hay registros para los filtros aplicados.',
    ): Response {
        $total = $totalReal ?? count($filas);
        $recortadas = array_slice($filas, 0, self::MAX_FILAS);
        $notaTruncado = $total > self::MAX_FILAS
            ? 'Mostrando los primeros '.self::MAX_FILAS." de {$total} registros; usa Exportar Excel para descargar el listado íntegro."
            : null;

        $nombre = $prefijoArchivo.'_'.now()->format('Ymd_His').'.pdf';

        AuditLog::record($accionAuditoria, $modeloAuditoria, $modeloId, [
            'filename' => $nombre,
            'formato' => 'pdf',
            'registros' => count($recortadas),
            'total' => $total,
            'truncado' => $notaTruncado !== null,
            ...$contextoAuditoria,
        ], $actor);

        $pdf = Pdf::loadView('pdf.reporte-listado', [
            'titulo' => $titulo,
            'subtitulo' => $subtitulo,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
            'total' => $total,
            'cabeceras' => $cabeceras,
            'filas' => $recortadas,
            'alineaciones' => $alineaciones,
            'kpis' => $kpis,
            'metadatos' => $metadatos,
            'indiceEstado' => $indiceEstado,
            'filaTotales' => $filaTotales,
            'orientacion' => $orientacion,
            'notaTruncado' => $notaTruncado,
            'textoVacio' => $textoVacio,
        ]);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$nombre}\"",
            'Cache-Control' => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
