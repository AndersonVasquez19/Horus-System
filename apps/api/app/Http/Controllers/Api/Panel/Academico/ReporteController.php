<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReportMatriculasRequest;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Matricula;
use App\Services\MatriculasExcelExport;
use App\Services\ReportesMatriculas;
use App\Services\ReportesTabulares;
use App\Support\ConfiguracionSistema;
use App\Support\Entrada;
use App\Support\HoraLocal;
use App\Support\Panel\ExportacionListado;
use App\Support\Panel\ExportacionPdfListado;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Reportes del panel académico: `matriculas` y `cobranza` (presentado como «Pagos»), más los tabulares de
 * {@see ReportesTabulares} (ediciones, certificados y estudiantes sin matrícula), que exigen además el permiso de su módulo.
 */
final class ReporteController extends Controller implements HasMiddleware
{
    /** Opciones máximas de los selectores de filtro. */
    private const MAX_OPCIONES = 500;

    private const MAX_OPCIONES_EDICION = 200;

    public function __construct(
        private readonly ReportesMatriculas $reportes,
        private readonly ReportesTabulares $tabulares,
    ) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:reportes.ver', only: ['index']),
            new Middleware('permission:reportes.exportar.excel', only: ['exportarExcel']),
            new Middleware('permission:reportes.exportar.pdf', only: ['exportarPdf']),
        ];
    }

    public function index(ReportMatriculasRequest $request): JsonResponse
    {
        $tipo = $request->tipo();
        $this->autorizarTipo($request, $tipo);

        if ($tipo === 'cobranza') {
            return $this->indexCobranza($request);
        }
        if ($tipo !== 'matriculas') {
            return $this->indexTabular($request, $tipo);
        }

        $consulta = $this->reportes->consulta($request);
        $resumen = $this->reportes->resumen($consulta);
        $lote = $this->reportes->lote($consulta, $request, $resumen['total']);

        $mostrarMontos = $this->puedeVerMontos($request);
        $totales = [
            'estudiantes' => $resumen['estudiantes'],
            'cursos' => $resumen['cursos'],
            'matriculas' => $lote->total(),
        ];
        if ($mostrarMontos && $request->user()?->hasRole('admin') === true) {
            $totales['ingresos'] = number_format($resumen['ingresos'], 2, '.', '');
        }

        return response()->json([
            'tipo' => 'matriculas',
            'data' => $lote->getCollection()->map(fn (Matricula $matricula): array => [
                'id' => $matricula->id,
                'estudiante' => $matricula->estudiante === null ? null : trim($matricula->estudiante->nombres.' '.$matricula->estudiante->apellidos),
                'curso' => $matricula->curso === null ? null : ['codigo' => $matricula->curso->codigo, 'nombre' => $matricula->curso->nombre],
                'fecha' => $matricula->fecha_matricula->toDateString(),
                'estado' => $matricula->estado,
                'monto_pagado' => ! $mostrarMontos || $matricula->monto_pagado === null ? null : number_format((float) $matricula->monto_pagado, 2, '.', ''),
            ])->values()->all(),
            'resumen' => $totales,
            'meta' => [
                'lote' => $lote->currentPage(),
                'lotes' => $lote->lastPage(),
                'tamano_lote' => ReportesMatriculas::TAMANO_LOTE,
                'total' => $lote->total(),
                'filtros' => $request->filters(),
                ...$this->opcionesDeFiltro($request),
                'montos' => $mostrarMontos,
            ],
        ]);
    }

    public function exportarExcel(ReportMatriculasRequest $request): BinaryFileResponse
    {
        $tipo = $request->tipo();
        $this->autorizarTipo($request, $tipo);

        $cursoFiltro = $request->filled('curso_id')
            ? Curso::withTrashed()->find(Entrada::entero($request->validated('curso_id')), ['id', 'codigo', 'nombre'])
            : null;
        $textoFiltros = $this->resumenFiltros($request, $cursoFiltro);

        if (isset(ReportesTabulares::PERMISOS[$tipo])) {
            return $this->exportarTabularExcel($request, $tipo, $textoFiltros);
        }

        if ($tipo === 'matriculas') {
            return $this->reportes->descargaTemporal(
                'xlsx',
                'report_excel_exported',
                fn (string $archivo) => app(MatriculasExcelExport::class)->write($this->reportes->consulta($request), $archivo, $textoFiltros, $this->puedeVerMontos($request)),
                $this->reportes->filtrosAuditados($request),
            );
        }

        [$cabeceras, $filasExcel, $tituloHoja, $subtitulo, $metaResumen] = $this->tablaPagosExcel($request);

        return $this->reportes->descargaTemporal(
            'xlsx',
            'report_excel_exported',
            fn (string $archivo) => $this->reportes->escribirXlsxTabla($cabeceras, $filasExcel, $tituloHoja, $archivo, [
                'titulo_reporte' => $tituloHoja,
                'subtitulo' => $subtitulo.' · '.$textoFiltros,
                'kpis' => $metaResumen,
                'columnas_entero' => [0],
                'columnas_centradas' => [1, 4, 8],
                'columnas_moneda' => [5, 6, 7],
                'indice_estado' => 8,
                'incluir_totales' => true,
            ]),
            [...$this->reportes->filtrosAuditados($request), 'tipo' => $tipo],
            'reporte-pagos',
        );
    }

    public function exportarPdf(ReportMatriculasRequest $request): BinaryFileResponse
    {
        $tipo = $request->tipo();
        $this->autorizarTipo($request, $tipo);

        $cursoFiltro = $request->filled('curso_id')
            ? Curso::withTrashed()->find(Entrada::entero($request->validated('curso_id')), ['id', 'codigo', 'nombre'])
            : null;
        $mostrarMontos = $this->puedeVerMontos($request);

        if (isset(ReportesTabulares::PERMISOS[$tipo])) {
            return $this->exportarTabularPdf($request, $tipo, $this->resumenFiltros($request, $cursoFiltro));
        }

        if ($tipo === 'matriculas' && ! $request->boolean('completo')) {
            $matriculas = $this->reportes->lote($this->reportes->consulta($request), $request);
            $subtotalLote = $matriculas->getCollection()->sum(fn (Matricula $m): float => Entrada::decimal($m->monto_pagado));

            // La vista solo es la plantilla del PDF; la interfaz del panel es la de apps/web.
            $pdf = Pdf::loadView('pdf.reporte-matriculas', [
                'matriculas' => $matriculas,
                'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
                'filtros' => $request->filters(),
                'limitePdf' => ReportesMatriculas::TAMANO_LOTE,
                'cursoFiltro' => $cursoFiltro,
                'subtotalLote' => $subtotalLote,
                'mostrarMontos' => $mostrarMontos,
            ]);

            return $this->reportes->descargaTemporal(
                'pdf',
                'report_pdf_exported',
                fn (string $archivo) => $pdf->save($archivo),
                $this->reportes->filtrosAuditados($request, $matriculas->currentPage()),
            );
        }

        if ($tipo === 'matriculas') {
            $consulta = $this->reportes->consulta($request);
            $resumen = $this->reportes->resumen($consulta);
            $totalReal = $resumen['total'];
            $registros = (clone $consulta)
                ->orderByDesc('fecha_matricula')
                ->orderByDesc('id')
                ->limit(ReportesMatriculas::MAX_PDF_COMPLETO)
                ->get();

            $sumaPagada = 0.0;
            $filasBooktabs = $registros->map(function (Matricula $m) use ($mostrarMontos, &$sumaPagada): array {
                $monto = $mostrarMontos ? Entrada::decimal($m->monto_pagado) : 0.0;
                $sumaPagada += $monto;

                return [
                    'dni' => $m->estudiante !== null ? $m->estudiante->dni : '—',
                    'estudiante' => $m->estudiante !== null ? trim($m->estudiante->nombres.' '.$m->estudiante->apellidos) : '—',
                    'curso' => $m->curso->nombre ?? '—',
                    'curso_codigo' => $m->curso->codigo ?? null,
                    'edicion' => $m->convocatoria !== null ? $m->convocatoria->codigo : null,
                    'fecha' => $m->fecha_matricula->format('d/m/Y'),
                    'estado' => ucfirst((string) $m->estado),
                    'monto' => $mostrarMontos && $m->monto_pagado !== null ? ConfiguracionSistema::monto($m->monto_pagado) : '—',
                ];
            })->all();

            $titulo = 'Reporte Consolidado de Matrículas';
            $subtitulo = $this->resumenFiltros($request, $cursoFiltro);
            $metaResumen = [
                'Matrículas' => (string) $resumen['total'],
                'Estudiantes' => (string) $resumen['estudiantes'],
                'Cursos' => (string) $resumen['cursos'],
                ...($mostrarMontos ? ['Total recaudado' => ConfiguracionSistema::monto($sumaPagada)] : []),
            ];
            $totalesBooktabs = [
                'etiqueta' => 'TOTAL GENERAL ('.count($filasBooktabs).' registros mostrados)',
                'monto' => $mostrarMontos ? ConfiguracionSistema::monto($sumaPagada) : '—',
            ];
            $notaTruncado = $totalReal > ReportesMatriculas::MAX_PDF_COMPLETO
                ? 'Mostrando los primeros '.ReportesMatriculas::MAX_PDF_COMPLETO." de {$totalReal} registros; usa Excel para descargar el listado íntegro."
                : null;
            $modoBooktabs = 'matriculas';
        } else {
            $datosCobranza = $this->reportes->cobranza($request);
            $todas = $datosCobranza['rows'];
            $totalReal = count($todas);
            $recortadas = array_slice($todas, 0, ReportesMatriculas::MAX_PDF_COMPLETO);

            $filasBooktabs = array_map(function (array $r): array {
                $totalNum = Entrada::decimal($r['total']);
                $pagadoNum = Entrada::decimal($r['pagado']);
                $porcentaje = $totalNum > 0.0 ? (int) min(100, max(0, round(($pagadoNum / $totalNum) * 100))) : 0;

                return [
                    'matricula_id' => $r['id'],
                    'dni' => $r['dni'] ?? '—',
                    'estudiante' => $r['estudiante'] ?? '—',
                    'curso' => $r['curso'] !== null ? $r['curso']['nombre'] : '—',
                    'curso_codigo' => $r['curso'] !== null ? $r['curso']['codigo'] : null,
                    'edicion' => $r['edicion'],
                    'total' => ConfiguracionSistema::monto($r['total']),
                    'pagado' => ConfiguracionSistema::monto($r['pagado']),
                    'saldo' => ConfiguracionSistema::monto($r['saldo']),
                    'estado' => ucfirst(Entrada::texto($r['estado'])),
                    'porcentaje' => $porcentaje,
                ];
            }, $recortadas);

            $facturadoNum = Entrada::decimal($datosCobranza['resumen']['total_facturado']);
            $cobradoNum = Entrada::decimal($datosCobranza['resumen']['cobrado']);
            $tasaCobro = $facturadoNum > 0.0 ? number_format(($cobradoNum / $facturadoNum) * 100, 1).'%' : '0.0%';

            $titulo = 'Estado de Obligaciones y Recaudación';
            $subtitulo = $this->resumenFiltros($request, $cursoFiltro);
            $metaResumen = [
                'Obligaciones' => (string) $datosCobranza['resumen']['obligaciones'],
                'Facturado' => ConfiguracionSistema::monto($datosCobranza['resumen']['total_facturado']),
                'Cobrado ('.$tasaCobro.')' => ConfiguracionSistema::monto($datosCobranza['resumen']['cobrado']),
                'Saldo pendiente' => ConfiguracionSistema::monto($datosCobranza['resumen']['saldo_pendiente']),
            ];
            $totalesBooktabs = [
                'etiqueta' => 'TOTAL GENERAL ('.count($filasBooktabs).' obligaciones mostradas)',
                'total' => ConfiguracionSistema::monto($datosCobranza['resumen']['total_facturado']),
                'pagado' => ConfiguracionSistema::monto($datosCobranza['resumen']['cobrado']),
                'saldo' => ConfiguracionSistema::monto($datosCobranza['resumen']['saldo_pendiente']),
            ];
            $notaTruncado = $totalReal > ReportesMatriculas::MAX_PDF_COMPLETO
                ? 'Mostrando las primeras '.ReportesMatriculas::MAX_PDF_COMPLETO." filas de {$totalReal}; usa Excel para descargar el listado íntegro."
                : null;
            $modoBooktabs = 'pagos';
        }

        $pdf = Pdf::loadView('pdf.reporte-academico', [
            'titulo' => $titulo,
            'subtitulo' => $subtitulo,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
            'total' => $totalReal,
            'cursoFiltro' => $cursoFiltro,
            'modoBooktabs' => $modoBooktabs,
            'filasBooktabs' => $filasBooktabs,
            'totalesBooktabs' => $totalesBooktabs,
            'metaResumen' => $metaResumen,
            'notaTruncado' => $notaTruncado,
        ]);

        return $this->reportes->descargaTemporal(
            'pdf',
            'report_pdf_exported',
            fn (string $archivo) => $pdf->save($archivo),
            [...$this->reportes->filtrosAuditados($request), 'tipo' => $tipo, 'completo' => true],
            $tipo === 'cobranza' ? 'reporte-pagos' : 'reporte-matriculas',
        );
    }

    private function indexCobranza(ReportMatriculasRequest $request): JsonResponse
    {
        $pagina = Entrada::entero(($request->validated('lote') ?? 1));
        $porPagina = ReportesMatriculas::TAMANO_LOTE;
        $datos = $this->reportes->loteCobranza($request, $pagina);
        $total = $datos['resumen']['obligaciones'];
        $ultima = max(1, (int) ceil($total / $porPagina));
        abort_if($pagina > $ultima, 404, 'El lote solicitado no existe. Vuelve a aplicar los filtros.');

        return response()->json([
            'tipo' => 'cobranza',
            'data' => $datos['rows'],
            'resumen' => $datos['resumen'],
            'meta' => [
                'lote' => $pagina,
                'lotes' => $ultima,
                'tamano_lote' => $porPagina,
                'total' => $total,
                'filtros' => $request->filters(),
                ...$this->opcionesDeFiltro($request),
            ],
        ]);
    }

    private function indexTabular(ReportMatriculasRequest $request, string $tipo): JsonResponse
    {
        $montos = $this->puedeVerMontos($request);
        $consulta = $this->tabulares->consulta($tipo, $request->filters());
        $porPagina = ReportesMatriculas::TAMANO_LOTE;
        $total = (clone $consulta)->count();
        $ultima = max(1, (int) ceil($total / $porPagina));
        $pagina = Entrada::entero(($request->validated('lote') ?? 1));
        abort_if($pagina > $ultima, 404, 'El lote solicitado no existe. Vuelve a aplicar los filtros.');

        return response()->json([
            'tipo' => $tipo,
            'data' => $this->tabulares->filas($tipo, (clone $consulta)->forPage($pagina, $porPagina)->get(), $montos),
            'columnas' => $this->tabulares->columnas($tipo, $montos),
            'resumen' => $this->tabulares->resumen($tipo, $consulta, $montos),
            'meta' => [
                'lote' => $pagina,
                'lotes' => $ultima,
                'tamano_lote' => $porPagina,
                'total' => $total,
                'filtros' => $request->filters(),
                ...$this->opcionesDeFiltro($request),
                'montos' => $montos,
            ],
        ]);
    }

    private function exportarTabularExcel(ReportMatriculasRequest $request, string $tipo, string $textoFiltros): BinaryFileResponse
    {
        [$columnas, $filas, $resumen, $total] = $this->tablaCompleta($request, $tipo, ExportacionListado::MAX_FILAS);
        $nota = $total > ExportacionListado::MAX_FILAS ? ' · Limitado a los primeros '.ExportacionListado::MAX_FILAS." de {$total}" : '';
        $indices = fn (array $formatos): array => array_keys(array_filter($columnas, fn (array $c): bool => in_array($c['formato'], $formatos, true)));

        $respuesta = $this->reportes->descargaTemporal(
            'xlsx',
            'report_excel_exported',
            fn (string $archivo) => $this->reportes->escribirXlsxTabla(
                array_column($columnas, 'titulo'),
                array_map(fn (array $celdas): array => $this->celdasLegibles($columnas, $celdas, false), $filas),
                mb_substr(ReportesTabulares::TITULOS[$tipo], 0, 31),
                $archivo,
                [
                    'titulo_reporte' => ReportesTabulares::TITULOS[$tipo],
                    'subtitulo' => $textoFiltros.$nota,
                    'kpis' => array_column($resumen, 'valor', 'etiqueta'),
                    'columnas_entero' => $indices(['numero']),
                    'columnas_centradas' => $indices(['fecha', 'estado_edicion', 'estado_certificado']),
                    'columnas_moneda' => $indices(['moneda']),
                ],
            ),
            [...$this->reportes->filtrosAuditados($request), 'tipo' => $tipo],
            'reporte-'.str_replace('_', '-', $tipo),
        );
        if ($nota !== '') {
            $respuesta->headers->set('X-Export-Truncated', 'true');
            $respuesta->headers->set('X-Export-Message', 'Exportación limitada a los primeros '.ExportacionListado::MAX_FILAS.' registros; afina los filtros para exportar todo.');
        }

        return $respuesta;
    }

    private function exportarTabularPdf(ReportMatriculasRequest $request, string $tipo, string $textoFiltros): BinaryFileResponse
    {
        [$columnas, $filas, $resumen, $total] = $this->tablaCompleta($request, $tipo, ExportacionPdfListado::MAX_FILAS);
        $pdf = Pdf::loadView('pdf.reporte-listado', [
            'titulo' => ReportesTabulares::TITULOS[$tipo],
            'subtitulo' => $textoFiltros,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
            'total' => $total,
            'cabeceras' => array_column($columnas, 'titulo'),
            'filas' => array_map(fn (array $celdas): array => $this->celdasLegibles($columnas, $celdas, true), $filas),
            'alineaciones' => array_map(fn (array $c): string => match ($c['formato']) {
                'texto' => 'left', 'moneda' => 'right', default => 'center',
            }, $columnas),
            'kpis' => array_column($resumen, 'valor', 'etiqueta'),
            'metadatos' => [],
            'indiceEstado' => null,
            'filaTotales' => [],
            'orientacion' => 'a4 landscape',
            'notaTruncado' => $total > ExportacionPdfListado::MAX_FILAS
                ? 'Mostrando los primeros '.ExportacionPdfListado::MAX_FILAS." de {$total} registros; usa Excel para descargar el listado íntegro."
                : null,
            'textoVacio' => 'No hay registros para los filtros aplicados.',
        ]);

        return $this->reportes->descargaTemporal(
            'pdf',
            'report_pdf_exported',
            fn (string $archivo) => $pdf->save($archivo),
            [...$this->reportes->filtrosAuditados($request), 'tipo' => $tipo],
            'reporte-'.str_replace('_', '-', $tipo),
        );
    }

    /** @return array{0: list<array{titulo: string, formato: string}>, 1: list<list<string|int|null>>, 2: list<array{etiqueta: string, valor: string}>, 3: int} */
    private function tablaCompleta(ReportMatriculasRequest $request, string $tipo, int $maximo): array
    {
        $montos = $this->puedeVerMontos($request);
        $consulta = $this->tabulares->consulta($tipo, $request->filters());
        $total = (clone $consulta)->count();
        $filas = $this->tabulares->filas($tipo, (clone $consulta)->limit($maximo)->get(), $montos);

        return [$this->tabulares->columnas($tipo, $montos), array_column($filas, 'celdas'), $this->tabulares->resumen($tipo, $consulta, $montos), $total];
    }

    /**
     * Fechas en formato local y estados legibles para los archivos.
     *
     * @param  list<array{titulo: string, formato: string}>  $columnas
     * @param  list<string|int|null>  $celdas
     * @return list<string|int|float|null>
     */
    private function celdasLegibles(array $columnas, array $celdas, bool $paraPdf): array
    {
        $salida = [];
        foreach ($celdas as $i => $valor) {
            $formato = $columnas[$i]['formato'] ?? 'texto';
            $salida[] = match (true) {
                $valor === null || $valor === '' => '—',
                $formato === 'fecha' => implode('/', array_reverse(explode('-', (string) $valor))),
                $formato === 'estado_edicion', $formato === 'estado_certificado' => ucfirst(str_replace('_', ' ', (string) $valor)),
                $formato === 'moneda' => $paraPdf ? ConfiguracionSistema::monto((string) $valor) : (float) $valor,
                default => $valor,
            };
        }

        return $salida;
    }

    /**
     * @return array{
     *     0: list<string>,
     *     1: list<list<string|int|float|null>>,
     *     2: string,
     *     3: string,
     *     4: array<string, string>
     * }
     */
    private function tablaPagosExcel(ReportMatriculasRequest $request): array
    {
        $d = $this->reportes->cobranza($request);

        $cabeceras = ['Matrícula', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Total', 'Cobrado', 'Saldo', 'Estado'];
        $filas = array_map(fn (array $r): array => [
            $r['id'],
            $r['dni'] ?? '—',
            $r['estudiante'] ?? '—',
            $r['curso'] !== null ? $r['curso']['codigo'].' · '.$r['curso']['nombre'] : '—',
            $r['edicion'] ?? '—',
            Entrada::decimal($r['total']),
            Entrada::decimal($r['pagado']),
            Entrada::decimal($r['saldo']),
            ucfirst(Entrada::texto($r['estado'])),
        ], $d['rows']);

        $metaResumen = [
            'Obligaciones' => (string) $d['resumen']['obligaciones'],
            'Facturado' => ConfiguracionSistema::monto($d['resumen']['total_facturado']),
            'Cobrado' => ConfiguracionSistema::monto($d['resumen']['cobrado']),
            'Saldo pendiente' => ConfiguracionSistema::monto($d['resumen']['saldo_pendiente']),
        ];

        return [
            $cabeceras,
            $filas,
            'Reporte de Pagos',
            'Estado de obligaciones y saldos del libro de pagos',
            $metaResumen,
        ];
    }

    private function resumenFiltros(ReportMatriculasRequest $request, ?Curso $cursoFiltro): string
    {
        $filtros = $request->filters();
        $partes = [];
        if (isset($filtros['estado'])) {
            $partes[] = 'Estado: '.ucfirst(str_replace('_', ' ', Entrada::texto($filtros['estado'])));
        }
        if ($cursoFiltro !== null) {
            $partes[] = 'Curso: '.$cursoFiltro->codigo.' · '.$cursoFiltro->nombre;
        }
        if (isset($filtros['busqueda']) && Entrada::texto($filtros['busqueda']) !== '') {
            $partes[] = 'Búsqueda: '.Entrada::texto($filtros['busqueda']);
        }
        if ($request->boolean('eliminados')) {
            $partes[] = 'Solo eliminadas';
        }
        if (isset($filtros['convocatoria'])) {
            $codigo = Convocatoria::withTrashed()->where('identificador', $filtros['convocatoria'])->value('codigo');
            $partes[] = 'Convocatoria: '.Entrada::texto($codigo);
        }
        if (isset($filtros['desde'])) {
            $partes[] = 'Desde: '.implode('/', array_reverse(explode('-', Entrada::texto($filtros['desde']))));
        }
        if (isset($filtros['hasta'])) {
            $partes[] = 'Hasta: '.implode('/', array_reverse(explode('-', Entrada::texto($filtros['hasta']))));
        }

        return $partes === [] ? 'Sin filtros adicionales' : implode(' · ', $partes);
    }

    /** Los importes pagados solo salen con `pagos.ver` (mismo criterio que la constancia de matrícula). */
    private function puedeVerMontos(ReportMatriculasRequest $request): bool
    {
        return $request->user()?->can('pagos.ver') === true;
    }

    private function autorizarTipo(ReportMatriculasRequest $request, string $tipo): void
    {
        $permiso = $tipo === 'cobranza' ? 'pagos.ver' : (ReportesTabulares::PERMISOS[$tipo] ?? null);
        if ($permiso !== null) {
            abort_unless($request->user()?->can($permiso) === true, 403);
        }
    }

    /**
     * Opciones de los filtros y tipos de reporte que este usuario puede abrir.
     *
     * @return array{cursos: list<array{id: int, codigo: string, nombre: string}>, convocatorias: list<array{identificador: string, codigo: string, nombre: string|null}>, tipos: list<string>}
     */
    private function opcionesDeFiltro(ReportMatriculasRequest $request): array
    {
        $usuario = $request->user();
        $tipos = ['matriculas'];
        foreach (['cobranza' => 'pagos.ver', ...ReportesTabulares::PERMISOS] as $tipo => $permiso) {
            if ($usuario?->can($permiso) === true) {
                $tipos[] = $tipo;
            }
        }

        return [
            'cursos' => $this->cursosDisponibles(),
            'convocatorias' => array_values(Convocatoria::query()
                ->orderByDesc('fecha_inicio')->orderByDesc('id')
                ->limit(self::MAX_OPCIONES_EDICION)
                ->get(['identificador', 'codigo', 'nombre'])
                ->map(fn (Convocatoria $c): array => ['identificador' => $c->identificador, 'codigo' => $c->codigo, 'nombre' => $c->nombre])
                ->all()),
            'tipos' => $tipos,
        ];
    }

    /** @return list<array{id: int, codigo: string, nombre: string}> */
    private function cursosDisponibles(): array
    {
        return array_values(Curso::withTrashed()
            ->orderBy('nombre')
            ->limit(self::MAX_OPCIONES)
            ->get(['id', 'codigo', 'nombre'])
            ->map(fn (Curso $c): array => ['id' => $c->id, 'codigo' => $c->codigo, 'nombre' => $c->nombre])
            ->all());
    }
}
