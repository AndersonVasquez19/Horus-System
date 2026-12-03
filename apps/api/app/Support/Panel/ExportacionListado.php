<?php

declare(strict_types=1);

namespace App\Support\Panel;

use App\Models\AuditLog;
use App\Support\Entrada;
use App\Support\EstiloExcelHorus;
use App\Support\SafeSpreadsheet;
use App\Support\SensitiveData;
use App\Support\SpreadsheetCellCache;
use App\Support\TemporaryExportFile;
use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\Settings;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;
use ZipArchive;

/**
 * Exportación segura de listados del panel en formato Excel (XLSX).
 * Reutiliza `SafeSpreadsheet`, neutraliza fórmulas, acota a `MAX_FILAS` informando truncamiento
 * mediante cabeceras y audita la descarga sin guardar texto libre de búsqueda.
 */
final class ExportacionListado
{
    public const MAX_FILAS = 5000;

    public static function formato(Request $request, string $predeterminado = 'xlsx'): string
    {
        return 'xlsx';
    }

    /**
     * @param  list<string>  $cabeceras
     * @param  iterable<int, list<string|int|float|null>>  $filas
     * @param  class-string|null  $modeloAuditoria
     * @param  array<string, mixed>  $contextoAuditoria
     */
    public static function responder(
        string $prefijo,
        string $tituloHoja,
        string $formato,
        array $cabeceras,
        iterable $filas,
        string $accionAuditoria,
        ?string $modeloAuditoria,
        int $actor,
        array $contextoAuditoria = [],
    ): BinaryFileResponse {
        $colectadas = [];
        $truncado = false;
        foreach ($filas as $fila) {
            if (count($colectadas) >= self::MAX_FILAS) {
                $truncado = true;
                break;
            }
            $colectadas[] = $fila;
        }

        $extension = 'xlsx';
        $nombre = $prefijo.'_'.now()->format('Ymd_His').'.'.$extension;

        AuditLog::record($accionAuditoria, $modeloAuditoria, null, [
            'filename' => $nombre,
            'formato' => $extension,
            'registros' => count($colectadas),
            'truncado' => $truncado,
            ...$contextoAuditoria,
        ], $actor);

        $cabecerasRespuesta = ['Cache-Control' => 'no-store, private'];
        if ($truncado) {
            $cabecerasRespuesta['X-Export-Truncated'] = 'true';
            $cabecerasRespuesta['X-Export-Message'] = 'Exportación limitada a los primeros '.self::MAX_FILAS.' registros; afina los filtros para exportar todo.';
        }

        $archivo = tempnam(sys_get_temp_dir(), 'horus_xlsx_');
        if ($archivo === false) {
            throw new RuntimeException('No se pudo crear el archivo temporal XLSX.');
        }

        $previousCache = Settings::getCache();
        $cache = new SpreadsheetCellCache;
        $spreadsheet = null;
        try {
            Settings::setCache($cache);
            $spreadsheet = new Spreadsheet;
            Settings::setCache($previousCache);
            $sheet = $spreadsheet->getActiveSheet();
            $subtitulo = $truncado
                ? 'Listado exportado (limitado a los primeros '.self::MAX_FILAS.' registros)'
                : 'Listado exportado desde el panel administrativo';

            $anchos = EstiloExcelHorus::prepararHoja(
                $spreadsheet,
                $sheet,
                $tituloHoja,
                'Listado de '.$tituloHoja,
                $cabeceras,
                $subtitulo,
                ['Total de registros' => (string) count($colectadas)],
            );

            $indiceEstado = null;
            $columnasCentradas = [];
            $columnasMoneda = [];
            foreach ($cabeceras as $idx => $cab) {
                $norm = mb_strtolower(trim($cab));
                if ($norm === 'estado') {
                    $indiceEstado = $idx;
                    $columnasCentradas[] = $idx;
                } elseif (
                    in_array($norm, ['id', 'dni', 'código', 'codigo', 'fecha', 'registrado', 'modalidad', 'categoría', 'categoria', 'publicado', 'edición', 'edicion', 'convocatoria', 'rol', 'tipo'], true)
                    || str_contains($norm, 'cupos')
                    || str_contains($norm, 'duración')
                    || str_contains($norm, 'duracion')
                ) {
                    $columnasCentradas[] = $idx;
                } elseif (str_contains($norm, 'precio') || str_contains($norm, 'monto') || str_contains($norm, 'total') || str_contains($norm, 'saldo')) {
                    $columnasMoneda[] = $idx;
                }
            }

            $estadosPorFila = [];
            $rowNumber = EstiloExcelHorus::FILA_DATOS_INICIO;
            foreach ($colectadas as $fila) {
                SafeSpreadsheet::writeRow($sheet, $rowNumber, $fila);
                EstiloExcelHorus::registrarAnchosFila($anchos, $fila);
                if ($indiceEstado !== null && isset($fila[$indiceEstado]) && count($estadosPorFila) < 2500) {
                    $estadosPorFila[$rowNumber] = (string) $fila[$indiceEstado];
                }
                $rowNumber++;
            }

            EstiloExcelHorus::finalizarHoja(
                $sheet,
                count($cabeceras),
                $rowNumber - 1,
                $anchos,
                columnasCentradas: $columnasCentradas,
                columnasMoneda: $columnasMoneda,
                indiceColumnaEstado: $indiceEstado,
                estadosPorFila: $estadosPorFila,
            );

            $writer = new Xlsx($spreadsheet);
            $writer->setPreCalculateFormulas(false);
            $writer->save($archivo);

            $zip = new ZipArchive;
            if ($zip->open($archivo, ZipArchive::CHECKCONS) !== true) {
                throw new RuntimeException('No se pudo completar el archivo XLSX.');
            }
            try {
                if ($zip->locateName('xl/worksheets/sheet1.xml') === false || $zip->locateName('xl/workbook.xml') === false) {
                    throw new RuntimeException('El archivo XLSX está incompleto.');
                }
            } finally {
                $zip->close();
            }

            $temporal = new TemporaryExportFile($archivo, false);

            return response()->download($temporal, $nombre, [
                ...$cabecerasRespuesta,
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            ])->deleteFileAfterSend(true);
        } catch (Throwable $e) {
            @unlink($archivo);
            throw $e;
        } finally {
            Settings::setCache($previousCache);
            try {
                $spreadsheet?->disconnectWorksheets();
            } finally {
                $cache->close();
            }
        }
    }
}
