<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReportMatriculasRequest;
use App\Models\Curso;
use App\Models\Matricula;
use App\Services\MatriculasExcelExport;
use App\Services\ReportesMatriculas;
use App\Support\ConfiguracionSistema;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Reportes del panel académico (`matriculas` y `cobranza`, este último presentado como «Pagos»).
 */
final class ReporteController extends Controller implements HasMiddleware
{
    public function __construct(private readonly ReportesMatriculas $reportes) {}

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

        if ($tipo !== 'matriculas') {
            return $this->indexSecundario($request, $tipo);
        }

        $consulta = $this->reportes->consulta($request);
        $resumen = $this->reportes->resumen($consulta);
        $lote = $this->reportes->lote($consulta, $request, $resumen['total']);

        $totales = [
            'estudiantes' => $resumen['estudiantes'],
            'cursos' => $resumen['cursos'],
            'matriculas' => $lote->total(),
        ];
        if ($request->user()?->hasRole('admin') === true) {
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
                'monto_pagado' => $matricula->monto_pagado === null ? null : number_format((float) $matricula->monto_pagado, 2, '.', ''),
            ])->values()->all(),
            'resumen' => $totales,
            'meta' => [
                'lote' => $lote->currentPage(),
                'lotes' => $lote->lastPage(),
                'tamano_lote' => ReportesMatriculas::TAMANO_LOTE,
                'total' => $lote->total(),
                'filtros' => $request->filters(),
                'cursos' => $this->cursosDisponibles(),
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

        if ($tipo === 'matriculas') {
            return $this->reportes->descargaTemporal(
                'xlsx',
                'report_excel_exported',
                fn (string $archivo) => app(MatriculasExcelExport::class)->write($this->reportes->consulta($request), $archivo, $textoFiltros),
                $this->reportes->filtrosAuditados($request),
            );
        }

        [$cabeceras, $filasExcel, $tituloHoja, $subtitulo, $metaResumen] = $this->tablaPagos($request, paraExcel: true);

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
            $filas = $registros->map(function (Matricula $m) use (&$sumaPagada): array {
                $monto = Entrada::decimal($m->monto_pagado);
                $sumaPagada += $monto;

                return [
                    $m->estudiante !== null ? $m->estudiante->dni : '—',
                    $m->estudiante !== null ? trim($m->estudiante->nombres.' '.$m->estudiante->apellidos) : '—',
                    $m->curso->nombre ?? '—',
                    $m->convocatoria !== null ? $m->convocatoria->codigo : '—',
                    $m->fecha_matricula->format('d/m/Y'),
                    ucfirst((string) $m->estado),
                    $m->monto_pagado !== null ? ConfiguracionSistema::monto($m->monto_pagado) : '—',
                ];
            })->all();

            $titulo = 'Reporte Completo de Matrículas';
            $subtitulo = 'Consolidado filtrado · '.$this->resumenFiltros($request, $cursoFiltro);
            $cabeceras = MatriculasExcelExport::CABECERAS;
            $alineaciones = ['center', 'left', 'left', 'center', 'center', 'center', 'right'];
            $indiceEstado = 5;
            $metaResumen = [
                'Matrículas' => (string) $resumen['total'],
                'Estudiantes' => (string) $resumen['estudiantes'],
                'Cursos' => (string) $resumen['cursos'],
                'Total pagado' => ConfiguracionSistema::monto($sumaPagada),
            ];
            $filaTotales = ['TOTAL GENERAL', '', '', '', '', '', ConfiguracionSistema::monto($sumaPagada)];
            $notaTruncado = $totalReal > ReportesMatriculas::MAX_PDF_COMPLETO
                ? 'Mostrando los primeros '.ReportesMatriculas::MAX_PDF_COMPLETO." de {$totalReal} registros; usa Excel para descargar el listado íntegro."
                : null;
        } else {
            [$cabeceras, $todasFilas, $titulo, $subtitulo, $metaResumen, $filaTotales] = $this->tablaPagos($request, paraExcel: false);
            $subtitulo = $subtitulo.' · '.$this->resumenFiltros($request, $cursoFiltro);
            $alineaciones = ['center', 'center', 'left', 'left', 'center', 'right', 'right', 'right', 'center'];
            $indiceEstado = 8;
            $totalReal = count($todasFilas);
            $filas = array_slice($todasFilas, 0, ReportesMatriculas::MAX_PDF_COMPLETO);
            $notaTruncado = $totalReal > ReportesMatriculas::MAX_PDF_COMPLETO
                ? 'Mostrando las primeras '.ReportesMatriculas::MAX_PDF_COMPLETO." filas de {$totalReal}; usa Excel para descargar el listado íntegro."
                : null;
        }

        $pdf = Pdf::loadView('pdf.reporte-academico', [
            'titulo' => $titulo,
            'subtitulo' => $subtitulo,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
            'total' => $totalReal,
            'cursoFiltro' => $cursoFiltro,
            'cabeceras' => $cabeceras,
            'alineaciones' => $alineaciones,
            'indiceEstado' => $indiceEstado,
            'filas' => $filas,
            'filaTotales' => $filaTotales,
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

    private function indexSecundario(ReportMatriculasRequest $request, string $tipo): JsonResponse
    {
        $datos = match ($tipo) {
            'cobranza' => $this->reportes->cobranza($request),
            default => throw new \InvalidArgumentException('Tipo de reporte no reconocido.'),
        };

        $todas = $datos['rows'];
        $total = count($todas);
        $porPagina = ReportesMatriculas::TAMANO_LOTE;
        $ultima = max(1, (int) ceil($total / $porPagina));
        $pagina = Entrada::entero(($request->validated('lote') ?? 1));
        abort_if($pagina > $ultima, 404, 'El lote solicitado no existe. Vuelve a aplicar los filtros.');

        return response()->json([
            'tipo' => $tipo,
            'data' => array_slice($todas, ($pagina - 1) * $porPagina, $porPagina),
            'resumen' => $datos['resumen'],
            'meta' => [
                'lote' => $pagina,
                'lotes' => $ultima,
                'tamano_lote' => $porPagina,
                'total' => $total,
                'filtros' => $request->filters(),
                'cursos' => $this->cursosDisponibles(),
            ],
        ]);
    }

    /**
     * @return array{
     *     0: list<string>,
     *     1: list<list<string|int|float|null>>,
     *     2: string,
     *     3: string,
     *     4: array<string, string>,
     *     5: list<string>
     * }
     */
    private function tablaPagos(ReportMatriculasRequest $request, bool $paraExcel): array
    {
        $d = $this->reportes->cobranza($request);

        $cabeceras = ['Matrícula', 'DNI', 'Estudiante', 'Curso', 'Edición', 'Total', 'Cobrado', 'Saldo', 'Estado'];
        $filas = array_map(fn (array $r): array => [
            $paraExcel ? $r['id'] : (string) $r['id'],
            $r['dni'] ?? '—',
            $r['estudiante'] ?? '—',
            $r['curso'] ? $r['curso']['codigo'].' · '.$r['curso']['nombre'] : '—',
            $r['edicion'] ?? '—',
            $paraExcel ? Entrada::decimal($r['total']) : ConfiguracionSistema::monto($r['total']),
            $paraExcel ? Entrada::decimal($r['pagado']) : ConfiguracionSistema::monto($r['pagado']),
            $paraExcel ? Entrada::decimal($r['saldo']) : ConfiguracionSistema::monto($r['saldo']),
            ucfirst(Entrada::texto($r['estado'])),
        ], $d['rows']);

        $metaResumen = [
            'Obligaciones' => (string) $d['resumen']['obligaciones'],
            'Facturado' => ConfiguracionSistema::monto($d['resumen']['total_facturado']),
            'Cobrado' => ConfiguracionSistema::monto($d['resumen']['cobrado']),
            'Saldo pendiente' => ConfiguracionSistema::monto($d['resumen']['saldo_pendiente']),
        ];

        $filaTotales = [
            'TOTAL GENERAL',
            '',
            '',
            '',
            '',
            ConfiguracionSistema::monto($d['resumen']['total_facturado']),
            ConfiguracionSistema::monto($d['resumen']['cobrado']),
            ConfiguracionSistema::monto($d['resumen']['saldo_pendiente']),
            '',
        ];

        return [
            $cabeceras,
            $filas,
            'Reporte de Pagos',
            'Estado de obligaciones y saldos del libro de pagos',
            $metaResumen,
            $filaTotales,
        ];
    }

    private function resumenFiltros(ReportMatriculasRequest $request, ?Curso $cursoFiltro): string
    {
        $filtros = $request->filters();
        $partes = [];
        if (isset($filtros['estado'])) {
            $partes[] = 'Estado: '.ucfirst(Entrada::texto($filtros['estado']));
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

        return $partes === [] ? 'Sin filtros adicionales' : implode(' · ', $partes);
    }

    private function autorizarTipo(ReportMatriculasRequest $request, string $tipo): void
    {
        if ($tipo === 'cobranza') {
            abort_unless($request->user()?->can('pagos.ver') === true, 403);
        }
    }

    /** @return list<array{id: int, codigo: string, nombre: string}> */
    private function cursosDisponibles(): array
    {
        return array_values(Curso::withTrashed()
            ->orderBy('nombre')
            ->get(['id', 'codigo', 'nombre'])
            ->map(fn (Curso $c): array => ['id' => $c->id, 'codigo' => $c->codigo, 'nombre' => $c->nombre])
            ->all());
    }
}
