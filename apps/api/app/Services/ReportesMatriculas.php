<?php

declare(strict_types=1);

namespace App\Services;

use App\Http\Requests\ReportMatriculasRequest;
use App\Models\AuditLog;
use App\Models\Matricula;
use App\Models\ObligacionPago;
use App\Support\BusquedaLike;
use App\Support\Entrada;
use App\Support\EstiloExcelHorus;
use App\Support\SafeSpreadsheet;
use App\Support\SpreadsheetCellCache;
use App\Support\TemporaryExportFile;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\Settings;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;
use ZipArchive;

/**
 * Consulta, paginación por lotes y descarga temporal de los reportes de matrículas (extraídas de
 * Admin\ReportController sin cambiar su comportamiento). La usan el panel Blade y la API de los paneles de apps/web.
 *
 * @phpstan-type CursoResumen array{codigo: string, nombre: string}
 * @phpstan-type FilaCobranza array{id: int, obligacion: string, estudiante: string|null, dni: string|null, curso: CursoResumen|null, edicion: string|null, concepto: string, total: string, pagado: string, saldo: string, estado: string}
 * @phpstan-type ResumenCobranza array{obligaciones: int, total_facturado: string, cobrado: string, saldo_pendiente: string}
 */
final class ReportesMatriculas
{
    public const TAMANO_LOTE = 50;

    public const MAX_PDF_COMPLETO = 500;

    /** @return Builder<Matricula> */
    public function consulta(ReportMatriculasRequest $request): Builder
    {
        // No hidratar observaciones ni datos personales que el reporte no utiliza.
        $query = Matricula::query()
            ->select(['id', 'estudiante_id', 'curso_id', 'convocatoria_id', 'fecha_matricula', 'estado', 'monto_pagado'])
            ->with(['estudiante:id,dni,nombres,apellidos', 'curso:id,codigo,nombre', 'convocatoria:id,codigo,nombre']);
        $filtros = $request->filters();

        if ($request->boolean('eliminados')) {
            $query->onlyTrashed();
        }
        if (isset($filtros['estado'])) {
            $query->where('estado', $filtros['estado']);
        }
        if (isset($filtros['curso_id'])) {
            $query->where('curso_id', $filtros['curso_id']);
        }
        $this->porPeriodoYEdicion($query, $filtros);
        if (isset($filtros['busqueda'])) {
            $busqueda = Entrada::texto($filtros['busqueda']);
            $query->where(function (Builder $query) use ($busqueda): void {
                $query->whereHas('estudiante', function (Builder $estudiante) use ($busqueda): void {
                    BusquedaLike::contiene($estudiante, ['dni', 'nombres', 'apellidos'], $busqueda);
                })->orWhereHas('curso', function (Builder $curso) use ($busqueda): void {
                    BusquedaLike::contiene($curso, ['codigo', 'nombre'], $busqueda);
                })->orWhereHas('convocatoria', function (Builder $conv) use ($busqueda): void {
                    BusquedaLike::contiene($conv, ['codigo', 'nombre'], $busqueda);
                });
            });
        }

        return $query;
    }

    /**
     * Rango de fecha de matrícula (columna `date`, sin zona) y edición.
     *
     * @param  Builder<Matricula>  $query
     * @param  array<string, mixed>  $filtros
     */
    private function porPeriodoYEdicion(Builder $query, array $filtros): void
    {
        if (isset($filtros['desde'])) {
            $query->whereDate('fecha_matricula', '>=', Entrada::texto($filtros['desde']));
        }
        if (isset($filtros['hasta'])) {
            $query->whereDate('fecha_matricula', '<=', Entrada::texto($filtros['hasta']));
        }
        if (isset($filtros['convocatoria'])) {
            $query->whereHas('convocatoria', fn (Builder $c) => $c->where('identificador', $filtros['convocatoria']));
        }
    }

    /**
     * El mismo agregado filtrado alimenta el resumen y el total del paginador. Los ingresos salen del libro de pagos
     * (transacciones confirmadas netas de reversos sobre obligaciones vigentes de las matrículas filtradas).
     *
     * @param  Builder<Matricula>  $query
     * @return array{total: int, estudiantes: int, cursos: int, ingresos: float}
     */
    public function resumen(Builder $query): array
    {
        $totales = (clone $query)->toBase()->select([])
            ->selectRaw('COUNT(*) as total, COUNT(DISTINCT estudiante_id) as estudiantes, COUNT(DISTINCT curso_id) as cursos')
            ->first();

        $netoLibro = DB::table('obligaciones_pago as o')
            ->join('transacciones_pago as t', fn ($j) => $j->on('t.obligacion_pago_id', '=', 'o.id')->where('t.estado', 'confirmada'))
            ->where('o.estado', 'vigente')
            ->whereIn('o.matricula_id', (clone $query)->toBase()->select('matriculas.id'))
            ->selectRaw("COALESCE(SUM(CASE WHEN t.tipo = 'pago' THEN t.monto ELSE -t.monto END), 0) as neto")
            ->value('neto') ?? 0;

        return [
            'total' => Entrada::entero($totales?->total),
            'estudiantes' => Entrada::entero($totales?->estudiantes),
            'cursos' => Entrada::entero($totales?->cursos),
            'ingresos' => max(0.0, Entrada::decimal($netoLibro)),
        ];
    }

    /**
     * @param  Builder<Matricula>  $query
     * @return LengthAwarePaginator<int, Matricula>
     */
    public function lote(Builder $query, ReportMatriculasRequest $request, ?int $total = null): LengthAwarePaginator
    {
        $matriculas = (clone $query)->orderByDesc('fecha_matricula')->orderByDesc('id')
            ->paginate(self::TAMANO_LOTE, ['*'], 'lote', Entrada::entero(($request->validated('lote') ?? 1)), $total)
            ->appends($request->filters());

        abort_if($matriculas->currentPage() > $matriculas->lastPage(), 404, 'El lote solicitado no existe. Vuelve a aplicar los filtros.');

        return $matriculas;
    }

    /**
     * Escribe el reporte en un temporal privado de nombre único, audita y lo entrega para descarga.
     *
     * El nombre interno es un UUID para que dos exportaciones simultáneas no compartan archivo.
     * Si la escritura o la auditoría fallan, el temporal (con datos personales) se borra antes
     * de propagar el error; en el camino feliz lo elimina deleteFileAfterSend().
     *
     * @param  callable(string): mixed  $escribir
     * @param  array<string, mixed>  $filtros
     */
    public function descargaTemporal(string $extension, string $accionAuditoria, callable $escribir, array $filtros = [], string $prefijo = 'reporte-matriculas'): BinaryFileResponse
    {
        $nombre = $prefijo.'-'.now()->format('Ymd-His').'.'.$extension;
        $disco = Storage::disk('local');
        if (! $disco->makeDirectory('exports')) {
            throw new RuntimeException('No se pudo crear el directorio temporal de exportación.');
        }

        $archivo = $disco->path('exports/'.Str::uuid()->toString().'.'.$extension);
        $temporal = new TemporaryExportFile($archivo, false);

        try {
            $escribir($archivo);

            clearstatcache(true, $archivo);
            if (! is_file($archivo) || filesize($archivo) === 0) {
                throw new RuntimeException('No se pudo completar el archivo de exportación.');
            }

            AuditLog::record($accionAuditoria, Matricula::class, null, ['filename' => $nombre, 'filtros' => $filtros]);

            return response()->download($temporal, $nombre, [
                'Cache-Control' => 'no-store, private',
                'X-Content-Type-Options' => 'nosniff',
            ])->deleteFileAfterSend(true);
        } catch (Throwable $error) {
            if (is_file($archivo)) {
                unlink($archivo);
            }

            throw $error;
        }
    }

    /**
     * Resumen acotado de los filtros usados en la exportación (el texto libre de búsqueda no se guarda).
     *
     * @return array{estado: string|null, curso_id: int|null, eliminados: bool, con_busqueda: bool, lote?: int, desde?: string, hasta?: string, convocatoria?: string}
     */
    public function filtrosAuditados(ReportMatriculasRequest $request, ?int $lote = null): array
    {
        $filtros = $request->filters();
        $resumen = [
            'estado' => isset($filtros['estado']) ? Entrada::texto($filtros['estado']) : null,
            'curso_id' => isset($filtros['curso_id']) ? Entrada::entero($filtros['curso_id']) : null,
            'eliminados' => $request->boolean('eliminados'),
            'con_busqueda' => isset($filtros['busqueda']) && Entrada::texto($filtros['busqueda']) !== '',
        ];

        if ($lote !== null) {
            $resumen['lote'] = $lote;
        }
        foreach (['desde', 'hasta', 'convocatoria'] as $campo) {
            if (isset($filtros[$campo])) {
                $resumen[$campo] = Entrada::texto($filtros[$campo]);
            }
        }

        return $resumen;
    }

    /** Confirmado neto (pagos menos reversos) de cada obligación, como subconsulta correlacionada. */
    private const SQL_CONFIRMADO = "(SELECT COALESCE(SUM(CASE WHEN t.tipo = 'pago' THEN t.monto ELSE -t.monto END), 0) FROM transacciones_pago t"
        ." WHERE t.obligacion_pago_id = obligaciones_pago.id AND t.estado = 'confirmada')";

    /**
     * Reporte de cobranza completo (obligaciones, cobrado neto y saldo pendiente), para las exportaciones.
     *
     * @return array{rows: list<FilaCobranza>, resumen: ResumenCobranza}
     */
    public function cobranza(ReportMatriculasRequest $request): array
    {
        $consulta = $this->consultaCobranza($request);
        $filas = [];
        (clone $consulta)->with($this->relacionesCobranza())->chunk(200, function ($lote) use (&$filas): void {
            foreach ($lote as $obligacion) {
                $filas[] = $this->filaCobranza($obligacion);
            }
        });

        return ['rows' => $filas, 'resumen' => $this->resumenCobranza($consulta)];
    }

    /**
     * Un lote del reporte de cobranza, paginado y totalizado en la base.
     *
     * @return array{rows: list<FilaCobranza>, resumen: ResumenCobranza}
     */
    public function loteCobranza(ReportMatriculasRequest $request, int $pagina): array
    {
        $consulta = $this->consultaCobranza($request);

        return [
            'rows' => array_values((clone $consulta)->with($this->relacionesCobranza())->forPage($pagina, self::TAMANO_LOTE)->get()
                ->map(fn (ObligacionPago $o): array => $this->filaCobranza($o))->all()),
            'resumen' => $this->resumenCobranza($consulta),
        ];
    }

    /** @return Builder<ObligacionPago> */
    private function consultaCobranza(ReportMatriculasRequest $request): Builder
    {
        $filtros = $request->filters();
        $query = ObligacionPago::query()
            ->whereHas('matricula', function (Builder $m) use ($filtros): void {
                if (isset($filtros['curso_id'])) {
                    $m->where('curso_id', Entrada::entero($filtros['curso_id']));
                }
                $this->porPeriodoYEdicion($m, $filtros);
            });

        if (isset($filtros['busqueda'])) {
            $b = Entrada::texto($filtros['busqueda']);
            $query->where(function (Builder $sub) use ($b): void {
                BusquedaLike::contiene($sub, ['concepto'], $b);
                $sub->orWhereHas('matricula', function (Builder $m) use ($b): void {
                    $m->whereHas('estudiante', fn (Builder $e) => BusquedaLike::contiene($e, ['dni', 'nombres', 'apellidos'], $b))
                        ->orWhereHas('curso', fn (Builder $c) => BusquedaLike::contiene($c, ['codigo', 'nombre'], $b))
                        ->orWhereHas('convocatoria', fn (Builder $cv) => BusquedaLike::contiene($cv, ['codigo', 'nombre'], $b));
                });
            });
        }

        $estado = isset($filtros['estado']) ? Entrada::texto($filtros['estado']) : '';
        // El filtro «anulada» es histórico; el resto solo muestra deuda cobrable (sin matrículas eliminadas ni anuladas).
        if ($estado === 'anulada') {
            $query->where('estado', 'anulada');
        } else {
            $query->cobrable();
        }

        // Se comparan céntimos redondeados para que SQLite (coma flotante) y PostgreSQL (numeric) coincidan.
        $confirmado = 'ROUND('.self::SQL_CONFIRMADO.' * 100)';
        $total = 'ROUND(monto_total * 100)';
        match ($estado) {
            'pagada' => $query->whereRaw("{$confirmado} >= {$total}"),
            'parcial' => $query->whereRaw("{$confirmado} < {$total}")->whereRaw("{$confirmado} > 0"),
            'pendiente' => $query->whereRaw("{$confirmado} < {$total}")->whereRaw("{$confirmado} <= 0"),
            default => $query,
        };

        return $query->orderByDesc('id');
    }

    /** @return list<string> */
    private function relacionesCobranza(): array
    {
        return ['matricula.estudiante:id,dni,nombres,apellidos', 'matricula.curso:id,codigo,nombre', 'matricula.convocatoria:id,codigo,nombre', 'transacciones'];
    }

    /** @return FilaCobranza */
    private function filaCobranza(ObligacionPago $ob): array
    {
        $saldos = app(GestionPagos::class)->saldos($ob);
        $mat = $ob->matricula;
        $est = $mat?->estudiante;
        $curso = $mat?->curso;

        return [
            'id' => $ob->matricula_id,
            'obligacion' => $ob->identificador,
            'estudiante' => $est ? trim($est->nombres.' '.$est->apellidos) : null,
            'dni' => $est?->dni,
            'curso' => $curso ? ['codigo' => $curso->codigo, 'nombre' => $curso->nombre] : null,
            'edicion' => $mat?->convocatoria?->codigo,
            'concepto' => $ob->concepto,
            'total' => GestionPagos::formato($saldos['total']),
            'pagado' => GestionPagos::formato($saldos['confirmado']),
            'saldo' => GestionPagos::formato(max(0, $saldos['total'] - $saldos['confirmado'])),
            'estado' => match (true) {
                $ob->estado === 'anulada' => 'anulada',
                $saldos['confirmado'] >= $saldos['total'] => 'pagada',
                $saldos['confirmado'] > 0 => 'parcial',
                default => 'pendiente',
            },
        ];
    }

    /**
     * Totales en céntimos calculados por la base sobre la misma consulta filtrada.
     *
     * @param  Builder<ObligacionPago>  $consulta
     * @return ResumenCobranza
     */
    private function resumenCobranza(Builder $consulta): array
    {
        $porFila = (clone $consulta)->reorder()->toBase()->select([])
            ->selectRaw('ROUND(monto_total * 100) as total, ROUND('.self::SQL_CONFIRMADO.' * 100) as confirmado');
        $totales = DB::query()->fromSub($porFila, 'f')
            ->selectRaw('COUNT(*) as obligaciones, COALESCE(SUM(total), 0) as facturado, COALESCE(SUM(confirmado), 0) as cobrado, '
                .'COALESCE(SUM(CASE WHEN total > confirmado THEN total - confirmado ELSE 0 END), 0) as saldo')
            ->first();

        return [
            'obligaciones' => Entrada::entero($totales?->obligaciones),
            'total_facturado' => GestionPagos::formato((int) round(Entrada::decimal($totales?->facturado))),
            'cobrado' => GestionPagos::formato((int) round(Entrada::decimal($totales?->cobrado))),
            'saldo_pendiente' => GestionPagos::formato((int) round(Entrada::decimal($totales?->saldo))),
        ];
    }

    /**
     * Genera un archivo XLSX seguro y estilizado desde cabeceras y filas tabulares.
     *
     * @param  list<string>  $cabeceras
     * @param  iterable<list<string|int|float|null>>  $filas
     * @param  array{
     *     titulo_reporte?: string,
     *     subtitulo?: string,
     *     kpis?: array<string, string>,
     *     columnas_centradas?: list<int>,
     *     columnas_moneda?: list<int>,
     *     columnas_entero?: list<int>,
     *     indice_estado?: int|null,
     *     incluir_totales?: bool,
     * }  $opciones
     */
    public function escribirXlsxTabla(array $cabeceras, iterable $filas, string $tituloHoja, string $archivo, array $opciones = []): void
    {
        $previousCache = Settings::getCache();
        $cache = new SpreadsheetCellCache;
        $spreadsheet = null;
        try {
            Settings::setCache($cache);
            $spreadsheet = new Spreadsheet;
            Settings::setCache($previousCache);
            $sheet = $spreadsheet->getActiveSheet();

            $anchos = EstiloExcelHorus::prepararHoja(
                $spreadsheet,
                $sheet,
                $tituloHoja,
                $opciones['titulo_reporte'] ?? $tituloHoja,
                $cabeceras,
                $opciones['subtitulo'] ?? '',
                $opciones['kpis'] ?? [],
            );

            $indiceEstado = $opciones['indice_estado'] ?? null;
            $estadosPorFila = [];
            $rowNumber = EstiloExcelHorus::FILA_DATOS_INICIO;
            foreach ($filas as $row) {
                SafeSpreadsheet::writeRow($sheet, $rowNumber, $row);
                EstiloExcelHorus::registrarAnchosFila($anchos, $row);
                if ($indiceEstado !== null && isset($row[$indiceEstado])) {
                    $estadosPorFila[$rowNumber] = (string) $row[$indiceEstado];
                }
                $rowNumber++;
            }

            EstiloExcelHorus::finalizarHoja(
                $sheet,
                count($cabeceras),
                $rowNumber - 1,
                $anchos,
                $opciones['columnas_centradas'] ?? [],
                $opciones['columnas_moneda'] ?? [],
                $opciones['columnas_entero'] ?? [],
                $indiceEstado,
                $estadosPorFila,
                $opciones['incluir_totales'] ?? false,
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
