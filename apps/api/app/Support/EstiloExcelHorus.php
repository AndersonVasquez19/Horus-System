<?php

declare(strict_types=1);

namespace App\Support;

use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Motor reutilizable de formato visual Booktabs (editorial-financiero) para exportaciones XLSX de Horus.
 *
 * Estructura fija de hoja (compatible con todas las suites de prueba):
 *  - Cuadrícula externa desactivada (showGridlines = false) para aspecto ejecutivo limpio
 *  - Fila 1: Título principal del reporte en negrita #0F172A sobre fondo blanco
 *  - Fila 2: Institución + fecha/hora local + filtros aplicados en gris pizarra #475569
 *  - Fila 3: Línea divisoria fina (1px #CBD5E1)
 *  - Fila 4: Banda de resumen / KPIs sobre #F8FAFC delimitada por filetes finos
 *  - Fila 5: Espaciador limpio
 *  - Fila 6: Cabeceras de tabla Booktabs (fondo blanco, borde superior medium #0F172A, borde inferior thin #0F172A)
 *  - Filas 7..N: Datos escritos mediante SafeSpreadsheet::writeRow() con filetes horizontales sutiles #E5E7EB
 *  - Fila N+1 (opcional): Fila TOTAL GENERAL con fórmula SUBTOTAL(9, ...) y doble línea contable inferior
 */
final class EstiloExcelHorus
{
    public const FILA_CABECERA = 6;

    public const FILA_DATOS_INICIO = 7;

    public const FORMATO_SOLES = '"S/" #,##0.00';

    public const FORMATO_ENTERO = '#,##0';

    private const MAX_FILAS_ESTILO_POR_FILA = 2500;

    private const COLOR_TINTA = '0F172A';

    private const COLOR_TEXTO = '1E293B';

    private const COLOR_TEXTO_SUAVE = '475569';

    private const COLOR_FONDO_KPI = 'F8FAFC';

    private const COLOR_FONDO_TOTAL = 'FAFAFA';

    private const COLOR_BORDE_FILA = 'E5E7EB';

    private const COLOR_BORDE_MEDIO = 'CBD5E1';

    /**
     * Configura metadatos del libro, encabezado Booktabs sobre blanco y fila de cabeceras.
     *
     * @param  list<string>  $cabeceras
     * @param  array<string, string>  $kpis
     * @return array<int, int> Longitudes iniciales por columna (para cálculo de anchos en streaming).
     */
    public static function prepararHoja(
        Spreadsheet $spreadsheet,
        Worksheet $sheet,
        string $tituloHoja,
        string $tituloReporte,
        array $cabeceras,
        string $subtitulo = '',
        array $kpis = [],
    ): array {
        $empresa = ConfiguracionSistema::nombreEmpresa();
        $totalColumnas = max(1, count($cabeceras));
        $ultimaColumna = Coordinate::stringFromColumnIndex($totalColumnas);

        $spreadsheet->getProperties()
            ->setCreator($empresa)
            ->setLastModifiedBy($empresa)
            ->setTitle($tituloReporte)
            ->setSubject($tituloReporte)
            ->setCompany($empresa);

        $spreadsheet->getDefaultStyle()->getFont()
            ->setName('Calibri')
            ->setSize(10)
            ->getColor()->setRGB(self::COLOR_TEXTO);

        $sheet->setTitle(mb_substr($tituloHoja, 0, 31));
        $sheet->setShowGridlines(true);

        // Fila 1: Título principal directo sobre papel blanco (simple y ordenado)
        $sheet->mergeCells("A1:{$ultimaColumna}1");
        $sheet->setCellValue('A1', $tituloReporte);
        $sheet->getStyle("A1:{$ultimaColumna}1")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 14,
                'color' => ['rgb' => self::COLOR_TINTA],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_BOTTOM,
            ],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(26);

        // Fila 2: Institución + fecha/hora local + filtros
        $marcaTiempo = $empresa.'  ·  Emitido: '.HoraLocal::ahora()->format('d/m/Y H:i').' (Lima)';
        $lineaMeta = trim($subtitulo) !== '' ? $marcaTiempo.'  ·  '.trim($subtitulo) : $marcaTiempo;
        $sheet->mergeCells("A2:{$ultimaColumna}2");
        $sheet->setCellValue('A2', $lineaMeta);
        $sheet->getStyle("A2:{$ultimaColumna}2")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'size' => 9.5,
                'color' => ['rgb' => self::COLOR_TEXTO_SUAVE],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ]);
        $sheet->getRowDimension(2)->setRowHeight(18);

        // Fila 3: Espaciador delgado
        $sheet->getRowDimension(3)->setRowHeight(6);

        // Fila 4: Banda de KPIs (se puede actualizar al final en streaming con escribirKpis)
        self::escribirKpis($sheet, $totalColumnas, $kpis);

        // Fila 5: Espaciador limpio
        $sheet->getRowDimension(5)->setRowHeight(8);

        // Fila 6: Cabeceras de tabla simple y ordenada (gris suave #F1F5F9, bordes limpios, línea inferior marcada)
        SafeSpreadsheet::writeRow($sheet, self::FILA_CABECERA, $cabeceras);
        $sheet->getStyle("A6:{$ultimaColumna}6")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 10,
                'color' => ['rgb' => self::COLOR_TINTA],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => 'F1F5F9'],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => self::COLOR_BORDE_MEDIO],
                ],
                'top' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => self::COLOR_TINTA],
                ],
                'bottom' => [
                    'borderStyle' => Border::BORDER_MEDIUM,
                    'color' => ['rgb' => self::COLOR_TINTA],
                ],
            ],
        ]);
        $sheet->getRowDimension(self::FILA_CABECERA)->setRowHeight(25);

        $anchos = [];
        foreach ($cabeceras as $cabecera) {
            $anchos[] = mb_strlen($cabecera) + 4;
        }

        return $anchos;
    }

    /**
     * Escribe o actualiza la banda de KPIs en la fila 4.
     *
     * @param  array<string, string>  $kpis
     */
    public static function escribirKpis(Worksheet $sheet, int $totalColumnas, array $kpis): void
    {
        $ultimaColumna = Coordinate::stringFromColumnIndex(max(1, $totalColumnas));
        $sheet->mergeCells("A4:{$ultimaColumna}4");

        if ($kpis === []) {
            $sheet->setCellValue('A4', '');
            $sheet->getRowDimension(4)->setRowHeight(4);

            return;
        }

        $segmentos = [];
        foreach ($kpis as $etiqueta => $valor) {
            $segmentos[] = "{$etiqueta}: {$valor}";
        }

        $sheet->setCellValue('A4', implode('     ·     ', $segmentos));
        $sheet->getStyle("A4:{$ultimaColumna}4")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 9.5,
                'color' => ['rgb' => self::COLOR_TINTA],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_FONDO_KPI],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
            'borders' => [
                'bottom' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => self::COLOR_BORDE_MEDIO],
                ],
            ],
        ]);
        $sheet->getRowDimension(4)->setRowHeight(24);
    }

    /**
     * Actualiza el rastreador de ancho máximo por columna sin leer celdas desde caché.
     *
     * @param  array<int, int>  $anchos
     * @param  list<string|int|float|null>  $fila
     */
    public static function registrarAnchosFila(array &$anchos, array $fila): void
    {
        foreach ($fila as $indice => $valor) {
            $longitud = $valor === null ? 1 : mb_strlen((string) $valor);
            if (! isset($anchos[$indice]) || $longitud > $anchos[$indice]) {
                $anchos[$indice] = $longitud;
            }
        }
    }

    /**
     * Aplica estilos Booktabs al cuerpo, formatos de número/moneda, fila de totales con doble línea contable,
     * tipografía semántica en estado, anchos de columna, autofiltro, paneles inmovilizados e impresión.
     *
     * @param  array<int, int>  $anchos
     * @param  list<int>  $columnasCentradas  Índices 0-based centrados (ej. DNI, Fecha, Estado).
     * @param  list<int>  $columnasMoneda  Índices 0-based numéricos con formato S/ #,##0.00.
     * @param  list<int>  $columnasEntero  Índices 0-based numéricos enteros centrados.
     * @param  array<int, string>  $estadosPorFila  Mapa [numFila => estadoNormalizado] para color tipográfico.
     */
    public static function finalizarHoja(
        Worksheet $sheet,
        int $totalColumnas,
        int $ultimaFilaDatos,
        array $anchos,
        array $columnasCentradas = [],
        array $columnasMoneda = [],
        array $columnasEntero = [],
        ?int $indiceColumnaEstado = null,
        array $estadosPorFila = [],
        bool $incluirFilaTotales = false,
    ): void {
        $totalColumnas = max(1, $totalColumnas);
        $ultimaColumna = Coordinate::stringFromColumnIndex($totalColumnas);
        $hayDatos = $ultimaFilaDatos >= self::FILA_DATOS_INICIO;

        // Alineación de cabeceras según tipo de columna
        foreach ($columnasCentradas as $idx) {
            $col = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->getStyle("{$col}6")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        }
        foreach ($columnasEntero as $idx) {
            $col = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->getStyle("{$col}6")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        }
        foreach ($columnasMoneda as $idx) {
            $col = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->getStyle("{$col}6")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        }

        if ($hayDatos) {
            $rangoDatos = 'A'.self::FILA_DATOS_INICIO.":{$ultimaColumna}{$ultimaFilaDatos}";
            $sheet->getStyle($rangoDatos)->applyFromArray([
                'font' => [
                    'name' => 'Calibri',
                    'size' => 10,
                    'color' => ['rgb' => self::COLOR_TEXTO],
                ],
                'alignment' => [
                    'vertical' => Alignment::VERTICAL_CENTER,
                ],
                'borders' => [
                    'allBorders' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => self::COLOR_BORDE_FILA],
                    ],
                    'bottom' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => self::COLOR_TINTA],
                    ],
                ],
            ]);

            foreach ($columnasCentradas as $idx) {
                $col = Coordinate::stringFromColumnIndex($idx + 1);
                $sheet->getStyle("{$col}".self::FILA_DATOS_INICIO.":{$col}{$ultimaFilaDatos}")
                    ->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            }
            foreach ($columnasEntero as $idx) {
                $col = Coordinate::stringFromColumnIndex($idx + 1);
                $rangoCol = "{$col}".self::FILA_DATOS_INICIO.":{$col}{$ultimaFilaDatos}";
                $sheet->getStyle($rangoCol)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                $sheet->getStyle($rangoCol)->getNumberFormat()->setFormatCode(self::FORMATO_ENTERO);
            }
            foreach ($columnasMoneda as $idx) {
                $col = Coordinate::stringFromColumnIndex($idx + 1);
                $rangoCol = "{$col}".self::FILA_DATOS_INICIO.":{$col}{$ultimaFilaDatos}";
                $sheet->getStyle($rangoCol)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                $sheet->getStyle($rangoCol)->getNumberFormat()->setFormatCode(self::FORMATO_SOLES);
            }

            // Altura de filas y tipografía semántica sobria en Estado (sin bloques de relleno pastel)
            $cantidadFilas = $ultimaFilaDatos - self::FILA_DATOS_INICIO + 1;
            if ($cantidadFilas <= self::MAX_FILAS_ESTILO_POR_FILA) {
                for ($fila = self::FILA_DATOS_INICIO; $fila <= $ultimaFilaDatos; $fila++) {
                    $sheet->getRowDimension($fila)->setRowHeight(22);
                }

                if ($indiceColumnaEstado !== null && $estadosPorFila !== []) {
                    $colEstado = Coordinate::stringFromColumnIndex($indiceColumnaEstado + 1);
                    foreach ($estadosPorFila as $numFila => $estado) {
                        $colorTexto = self::colorTextoEstado($estado);
                        if ($colorTexto !== null) {
                            $sheet->getStyle("{$colEstado}{$numFila}")->applyFromArray([
                                'font' => [
                                    'bold' => true,
                                    'color' => ['rgb' => $colorTexto],
                                ],
                            ]);
                        }
                    }
                }
            }

            // Fila de totales dinámicos Booktabs (regla superior fina + doble línea contable inferior)
            if ($incluirFilaTotales && $columnasMoneda !== []) {
                $filaTotal = $ultimaFilaDatos + 1;
                $sheet->setCellValue("A{$filaTotal}", 'TOTAL GENERAL');
                foreach ($columnasMoneda as $idx) {
                    $col = Coordinate::stringFromColumnIndex($idx + 1);
                    $formula = sprintf('=SUBTOTAL(9,%s%d:%s%d)', $col, self::FILA_DATOS_INICIO, $col, $ultimaFilaDatos);
                    $sheet->setCellValue("{$col}{$filaTotal}", $formula);
                    $sheet->getStyle("{$col}{$filaTotal}")->getNumberFormat()->setFormatCode(self::FORMATO_SOLES);
                    $sheet->getStyle("{$col}{$filaTotal}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                }
                $sheet->getStyle("A{$filaTotal}:{$ultimaColumna}{$filaTotal}")->applyFromArray([
                    'font' => [
                        'name' => 'Calibri',
                        'bold' => true,
                        'size' => 10,
                        'color' => ['rgb' => self::COLOR_TINTA],
                    ],
                    'fill' => [
                        'fillType' => Fill::FILL_SOLID,
                        'startColor' => ['rgb' => self::COLOR_FONDO_TOTAL],
                    ],
                    'alignment' => [
                        'vertical' => Alignment::VERTICAL_CENTER,
                    ],
                    'borders' => [
                        'top' => [
                            'borderStyle' => Border::BORDER_THIN,
                            'color' => ['rgb' => self::COLOR_TINTA],
                        ],
                        'bottom' => [
                            'borderStyle' => Border::BORDER_DOUBLE,
                            'color' => ['rgb' => self::COLOR_TINTA],
                        ],
                    ],
                ]);
                $sheet->getRowDimension($filaTotal)->setRowHeight(25);
            }
        }

        // Anchos de columna calibrados con tope mínimo/máximo
        for ($i = 0; $i < $totalColumnas; $i++) {
            $col = Coordinate::stringFromColumnIndex($i + 1);
            $largo = $anchos[$i] ?? 12;
            if (in_array($i, $columnasMoneda, true)) {
                $ancho = max(16, min(22, $largo + 6));
            } else {
                $ancho = max(12, min(42, $largo + 4));
            }
            $sheet->getColumnDimension($col)->setWidth($ancho);
        }

        // Panel inmovilizado debajo de las cabeceras + Autofiltro en la tabla de datos
        $sheet->freezePane('A'.self::FILA_DATOS_INICIO);
        $ultimaFilaFiltro = $hayDatos ? $ultimaFilaDatos : self::FILA_CABECERA;
        $sheet->setAutoFilter('A'.self::FILA_CABECERA.":{$ultimaColumna}{$ultimaFilaFiltro}");

        // Configuración de impresión: horizontal, ajustar a 1 página de ancho, repetir cabeceras
        $pageSetup = $sheet->getPageSetup();
        $pageSetup->setOrientation(PageSetup::ORIENTATION_LANDSCAPE);
        $pageSetup->setPaperSize(PageSetup::PAPERSIZE_A4);
        $pageSetup->setFitToWidth(1);
        $pageSetup->setFitToHeight(0);
        $pageSetup->setFitToPage(true);
        $pageSetup->setRowsToRepeatAtTopByStartAndEnd(self::FILA_CABECERA, self::FILA_CABECERA);
    }

    private static function colorTextoEstado(string $estado): ?string
    {
        return match (mb_strtolower(trim($estado))) {
            'pagada', 'pagado', 'activo', 'activa', 'aprobado', 'aprobada', 'completado', 'finalizado' => '166534',
            'pendiente', 'parcial', 'en revision', 'en_revision', 'en proceso', 'en_proceso' => 'B45309',
            'vencida', 'vencido', 'anulada', 'anulado', 'rechazado', 'rechazada', 'cancelado', 'cancelada' => 'B91C1C',
            default => null,
        };
    }
}
