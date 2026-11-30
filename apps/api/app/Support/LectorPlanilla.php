<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Throwable;
use ZipArchive;

/**
 * Lectura acotada de una planilla XLSX subida por el panel (matrícula masiva e importación de estudiantes). Comprueba tamaño,
 * estructura ZIP y descompresión máxima antes de interpretar nada, y solo lee valores de la primera hoja.
 */
final class LectorPlanilla
{
    public const MAX_BYTES = 1_048_576;

    /** Descompresión máxima admitida del XLSX (frente a archivos «bomba»). */
    private const MAX_DESCOMPRIMIDO = 20_971_520;

    private const MAX_ENTRADAS = 200;

    /**
     * Separa la fila de encabezados y devuelve la posición de cada columna reconocida (sin tildes ni mayúsculas).
     *
     * @param  list<string>  $columnas
     * @return array{0: array<string, int>, 1: array<int, array<int, mixed>>} índices por columna y filas de datos
     */
    public static function leer(string $ruta, array $columnas): array
    {
        if (! is_file($ruta) || filesize($ruta) === false || filesize($ruta) === 0 || filesize($ruta) > self::MAX_BYTES) {
            self::rechazar('La planilla debe pesar hasta 1 MB.');
        }
        $zip = new ZipArchive;
        if ($zip->open($ruta, ZipArchive::CHECKCONS) !== true) {
            self::rechazar('El archivo no es una planilla Excel (.xlsx) válida.');
        }
        $total = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $total += (int) ($zip->statIndex($i)['size'] ?? 0);
        }
        $entradas = $zip->numFiles;
        $zip->close();
        if ($entradas > self::MAX_ENTRADAS || $total > self::MAX_DESCOMPRIMIDO) {
            self::rechazar('La planilla es demasiado grande o no tiene el formato esperado.');
        }

        try {
            $lector = IOFactory::createReader('Xlsx');
            $lector->setReadDataOnly(true);
            $libro = $lector->load($ruta);
            $matriz = $libro->getSheet(0)->toArray(null, false, false, false);
            $libro->disconnectWorksheets();
        } catch (Throwable) {
            self::rechazar('No se pudo leer la planilla. Usa la planilla modelo y guárdala como .xlsx.');
        }

        $cabecera = array_shift($matriz) ?? [];
        $indices = [];
        foreach ($cabecera as $i => $titulo) {
            $clave = self::clave($titulo);
            if (in_array($clave, $columnas, true) && ! isset($indices[$clave])) {
                $indices[$clave] = (int) $i;
            }
        }

        return [$indices, $matriz];
    }

    /** Texto de una celda, acotado. Un DNI guardado como número recupera los ceros de la izquierda. */
    public static function texto(mixed $valor, bool $esDni = false): string
    {
        if (is_int($valor) || is_float($valor)) {
            return $esDni ? str_pad((string) (int) $valor, 8, '0', STR_PAD_LEFT) : (string) $valor;
        }

        return mb_substr(trim(Entrada::texto($valor)), 0, 255);
    }

    public static function rechazar(string $mensaje): never
    {
        throw ValidationException::withMessages(['archivo' => $mensaje]);
    }

    private static function clave(mixed $titulo): string
    {
        $t = mb_strtolower(trim(Entrada::texto($titulo)));

        return strtr($t, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ñ' => 'n', ' ' => '_']);
    }
}
