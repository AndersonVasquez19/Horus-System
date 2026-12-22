<?php

declare(strict_types=1);

namespace App\Support;

use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class SafeSpreadsheet
{
    /** Neutraliza fórmulas de Excel (=, +, -, @, tab, CR). */
    public static function sanitize(mixed $value): string
    {
        if ($value === null) {
            return '';
        }

        $text = is_scalar($value) || $value instanceof \Stringable ? (string) $value : '';
        if ($text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$text;
        }

        return $text;
    }

    /**
     * Genera y transmite un archivo XLSX seguro.
     *
     * @param  list<string>  $headers
     * @param  iterable<int, list<mixed>>  $rows
     */
    public static function download(string $filename, array $headers, iterable $rows, string $sheetTitle = 'Datos'): StreamedResponse
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle(mb_substr($sheetTitle, 0, 31));

        foreach ($headers as $colIndex => $header) {
            $cell = $sheet->getCell([$colIndex + 1, 1]);
            $cell->setValueExplicit(self::sanitize($header), DataType::TYPE_STRING);
        }

        $lastCol = max(1, count($headers));
        $sheet->getStyle([1, 1, $lastCol, 1])->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '1B4469'],
            ],
        ]);

        $rowIndex = 2;
        foreach ($rows as $row) {
            foreach ($row as $colIndex => $val) {
                if (is_int($val) || is_float($val)) {
                    $sheet->setCellValueExplicit([$colIndex + 1, $rowIndex], $val, DataType::TYPE_NUMERIC);
                } else {
                    $sheet->setCellValueExplicit([$colIndex + 1, $rowIndex], self::sanitize($val), DataType::TYPE_STRING);
                }
            }
            $rowIndex++;
        }

        for ($c = 1; $c <= $lastCol; $c++) {
            $sheet->getColumnDimensionByColumn($c)->setAutoSize(true);
        }

        $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $filename) ?: 'exportacion.xlsx';

        return response()->streamDownload(function () use ($spreadsheet): void {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
            $spreadsheet->disconnectWorksheets();
        }, $safeName, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'no-store, private',
        ]);
    }
}
