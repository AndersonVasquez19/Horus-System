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
 * Motor reutilizable de formato visual e impresión para exportaciones XLSX de Horus.
 *
 * Estructura fija de hoja:
 *  - Fila 1: Banner institucional (empresa + título)
 *  - Fila 2: Metadatos (fecha/hora local + subtítulo / filtros aplicados)
 *  - Fila 3: Barra de acento turquesa (#19A7A1)
 *  - Fila 4: Banda de resumen / KPIs
 *  - Fila 5: Espaciador
 *  - Fila 6: Cabeceras de tabla (autofiltro + panel inmovilizado debajo)
 *  - Filas 7..N: Datos escritos mediante SafeSpreadsheet::writeRow()
 *  - Fila N+1 (opcional): Fila TOTAL GENERAL con fórmula SUBTOTAL(9, ...)
 */
final class EstiloExcelHorus
{
    public const FILA_CABECERA = 6;

    public const FILA_DATOS_INICIO = 7;

    public const FORMATO_SOLES = '"S/" #,##0.00';

    public const FORMATO_ENTERO = '#,##0';

    private const MAX_FILAS_ESTILO_POR_FILA = 2500;

    private const COLOR_NAVY = '0A2540';

    private const COLOR_AZUL = '176B9A';

    private const COLOR_ACENTO = '19A7A1';

    private const COLOR_FONDO_META = 'F4F7FB';

    private const COLOR_FONDO_KPI = 'F8FAFC';

    private const COLOR_FONDO_TOTAL = 'E2E8F0';

    private const COLOR_TEXTO = '172B3A';

    private const COLOR_TEXTO_SUAVE = '475569';

    private const COLOR_BORDE = 'E2E8F0';

    private const COLOR_BORDE_MEDIO = 'CBD5E1';

    /**
     * Configura metadatos del libro, encabezado institucional y fila de cabeceras.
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

        // Fila 1: Banner institucional
        $sheet->mergeCells("A1:{$ultimaColumna}1");
        $sheet->setCellValue('A1', mb_strtoupper($empresa).' — '.mb_strtoupper($tituloReporte));
        $sheet->getStyle("A1:{$ultimaColumna}1")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 13,
                'color' => ['rgb' => 'FFFFFF'],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_NAVY],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
                'indent' => 1,
            ],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(30);

        // Fila 2: Fecha de emisión + subtítulo/filtros
        $marcaTiempo = 'Generado: '.HoraLocal::ahora()->format('d/m/Y H:i').' (Lima)';
        $lineaMeta = trim($subtitulo) !== '' ? $marcaTiempo.'   ·   '.trim($subtitulo) : $marcaTiempo;
        $sheet->mergeCells("A2:{$ultimaColumna}2");
        $sheet->setCellValue('A2', $lineaMeta);
        $sheet->getStyle("A2:{$ultimaColumna}2")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'size' => 9.5,
                'color' => ['rgb' => self::COLOR_TEXTO_SUAVE],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_FONDO_META],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
                'indent' => 1,
            ],
        ]);
        $sheet->getRowDimension(2)->setRowHeight(20);

        // Fila 3: Barra de acento turquesa
        $sheet->mergeCells("A3:{$ultimaColumna}3");
        $sheet->getStyle("A3:{$ultimaColumna}3")->applyFromArray([
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_ACENTO],
            ],
        ]);
        $sheet->getRowDimension(3)->setRowHeight(4);

        // Fila 4: Banda de KPIs (se puede actualizar al final en streaming con escribirKpis)
        self::escribirKpis($sheet, $totalColumnas, $kpis);

        // Fila 5: Espaciador
        $sheet->getRowDimension(5)->setRowHeight(8);

        // Fila 6: Cabeceras de tabla
        SafeSpreadsheet::writeRow($sheet, self::FILA_CABECERA, $cabeceras);
        $sheet->getStyle("A6:{$ultimaColumna}6")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 10,
                'color' => ['rgb' => 'FFFFFF'],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_AZUL],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => [
                'bottom' => [
                    'borderStyle' => Border::BORDER_MEDIUM,
                    'color' => ['rgb' => self::COLOR_NAVY],
                ],
            ],
        ]);
        $sheet->getRowDimension(self::FILA_CABECERA)->setRowHeight(26);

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

        $sheet->setCellValue('A4', implode('    |    ', $segmentos));
        $sheet->getStyle("A4:{$ultimaColumna}4")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'bold' => true,
                'size' => 9.5,
                'color' => ['rgb' => self::COLOR_NAVY],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => self::COLOR_FONDO_KPI],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_LEFT,
                'vertical' => Alignment::VERTICAL_CENTER,
                'indent' => 1,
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
     * Aplica estilos finales al cuerpo, formatos de número/moneda, fila de totales,
     * semáforo de estado, anchos de columna, autofiltro, paneles inmovilizados e impresión.
     *
     * @param  array<int, int>  $anchos
     * @param  list<int>  $columnasCentradas  Índices 0-based centrados (ej. DNI, Fecha, Estado).
     * @param  list<int>  $columnasMoneda  Índices 0-based numéricos con formato S/ #,##0.00.
     * @param  list<int>  $columnasEntero  Índices 0-based numéricos enteros centrados.
     * @param  array<int, string>  $estadosPorFila  Mapa [numFila => estadoNormalizado] para semáforo.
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
                    'bottom' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => self::COLOR_BORDE],
                    ],
                    'insideHorizontal' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => self::COLOR_BORDE],
                    ],
                ],
            ]);

            // Alineación y formato por columna (O(columnas), óptimo para miles de filas)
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

            // Zebra striping y semáforo de estado (acotado para no penalizar exportaciones masivas)
            $cantidadFilas = $ultimaFilaDatos - self::FILA_DATOS_INICIO + 1;
            if ($cantidadFilas <= self::MAX_FILAS_ESTILO_POR_FILA) {
                for ($fila = self::FILA_DATOS_INICIO; $fila <= $ultimaFilaDatos; $fila++) {
                    $sheet->getRowDimension($fila)->setRowHeight(20);
                    if (($fila - self::FILA_DATOS_INICIO) % 2 === 1) {
                        $sheet->getStyle("A{$fila}:{$ultimaColumna}{$fila}")
                            ->getFill()
                            ->setFillType(Fill::FILL_SOLID)
                            ->getStartColor()->setRGB(self::COLOR_FONDO_KPI);
                    }
                }

                if ($indiceColumnaEstado !== null && $estadosPorFila !== []) {
                    $colEstado = Coordinate::stringFromColumnIndex($indiceColumnaEstado + 1);
                    foreach ($estadosPorFila as $numFila => $estado) {
                        $paleta = self::paletaEstado($estado);
                        if ($paleta !== null) {
                            $sheet->getStyle("{$colEstado}{$numFila}")->applyFromArray([
                                'font' => [
                                    'bold' => true,
                                    'color' => ['rgb' => $paleta['texto']],
                                ],
                                'fill' => [
                                    'fillType' => Fill::FILL_SOLID,
                                    'startColor' => ['rgb' => $paleta['fondo']],
                                ],
                            ]);
                        }
                    }
                }
            }

            // Fila de totales dinámicos (SUBTOTAL respeta el autofiltro en Excel)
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
                        'color' => ['rgb' => self::COLOR_NAVY],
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
                            'borderStyle' => Border::BORDER_DOUBLE,
                            'color' => ['rgb' => self::COLOR_NAVY],
                        ],
                        'bottom' => [
                            'borderStyle' => Border::BORDER_THIN,
                            'color' => ['rgb' => self::COLOR_BORDE_MEDIO],
                        ],
                    ],
                ]);
                $sheet->getRowDimension($filaTotal)->setRowHeight(24);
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

    /**
     * @return array{fondo: string, texto: string}|null
     */
    private static function paletaEstado(string $estado): ?array
    {
        return match (mb_strtolower(trim($estado))) {
            'pagada', 'pagado', 'activo', 'activa', 'aprobado', 'aprobada', 'completado', 'finalizado' => [
                'fondo' => 'DCFCE7',
                'texto' => '166534',
            ],
            'pendiente', 'parcial', 'en revision', 'en_revision', 'en proceso', 'en_proceso' => [
                'fondo' => 'FEF3C7',
                'texto' => '92400E',
            ],
            'vencida', 'vencido', 'anulada', 'anulado', 'rechazado', 'rechazada', 'cancelado', 'cancelada' => [
                'fondo' => 'FEE2E2',
                'texto' => '991B1B',
            ],
            default => null,
        };
    }
}
