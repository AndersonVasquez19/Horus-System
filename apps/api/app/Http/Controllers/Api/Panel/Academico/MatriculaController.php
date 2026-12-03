<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMatriculaRequest;
use App\Http\Requests\UpdateMatriculaRequest;
use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\Matricula;
use App\Services\GestionMatriculas;
use App\Services\GestionPagos;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\HoraLocal;
use App\Support\ListFilter;
use App\Support\OpcionesMatricula;
use App\Support\Panel\Listado;
use App\Support\ConfiguracionSistema;
use App\Support\EstiloExcelHorus;
use App\Support\SafeSpreadsheet;
use App\Support\SpreadsheetCellCache;
use App\Support\TemporaryExportFile;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use PhpOffice\PhpSpreadsheet\Settings;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Throwable;
use ZipArchive;

/**
 * Matrículas del panel académico.
 *
 * Toda escritura pasa por {@see GestionMatriculas}, sin atajos: transacción, protocolo de bloqueo (cursos por id →
 * estudiantes por id → matrícula), relectura de elegibilidad, duplicado y cupo bajo bloqueo, y auditoría como
 * última escritura. La validación HTTP son los mismos Form Requests del Blade. Los permisos son los mismos por
 * acción (`matriculas.ver|crear|editar|anular|eliminar|restaurar|exportar`).
 */
final class MatriculaController extends Controller implements HasMiddleware
{
    /** Estados válidos de una matrícula (filtro del listado y de la exportación). */
    public const ESTADOS_VALIDOS = ['pendiente', 'pagada', 'anulada'];

    private const ORDENABLES = [
        'fecha' => 'matriculas.fecha_matricula',
        'creado' => 'matriculas.created_at',
        'estado' => 'matriculas.estado',
    ];

    /** Acciones de auditoría que forman el historial de una matrícula. */
    private const ACCIONES_HISTORIAL = [
        'matricula_creada',
        'matricula_actualizada',
        'matricula_estado_derivado',
        'matricula_anulada',
        'matricula_eliminada',
        'matricula_restaurada',
    ];

    public function __construct(private readonly GestionMatriculas $gestion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:matriculas.ver', only: ['index', 'show', 'constancia']),
            new Middleware('permission:matriculas.crear', only: ['store']),
            new Middleware('permission:matriculas.editar', only: ['update', 'etiqueta', 'encuesta']),
            new Middleware('permission:matriculas.anular', only: ['anular']),
            new Middleware('permission:matriculas.eliminar', only: ['destroy']),
            new Middleware('permission:matriculas.restaurar', only: ['restaurar']),
            new Middleware('permission:matriculas.exportar', only: ['exportar']),
            // Como en el Blade: entra cualquiera de los tres; cada contexto exige después el suyo.
            new Middleware('permission:matriculas.ver|matriculas.crear|matriculas.editar', only: ['opcionesEstudiantes', 'opcionesCursos']),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        [$query, $filtros] = $this->consultaFiltrada($request);
        $orden = Listado::ordenar($query, $request, self::ORDENABLES, '-fecha');
        $mostrarMontos = $this->puedeVerMontos($request);

        $respuesta = Listado::responder(
            Listado::paginar($query, $request),
            fn (Matricula $matricula): array => self::resumen($matricula, $mostrarMontos),
            $orden,
            $filtros,
        );
        $contenido = Listado::contenido($respuesta);
        // Solo las más recientes: el selector no crece sin límite con el historial.
        $contenido['meta']['convocatorias'] = Convocatoria::query()
            ->orderByDesc('fecha_inicio')
            ->orderBy('codigo')
            ->limit(200)
            ->get(['identificador', 'codigo', 'nombre'])
            ->map(fn (Convocatoria $c): array => [
                'identificador' => $c->identificador,
                'codigo' => $c->codigo,
                'nombre' => $c->nombre,
            ])->all();

        return response()->json($contenido);
    }

    public function show(Request $request, int $matricula): JsonResponse
    {
        $modelo = Matricula::withTrashed()->with(['estudiante', 'curso', 'convocatoria', 'obligacionPago.transacciones'])->findOrFail($matricula);

        return response()->json(['data' => $this->detalle($modelo, true, $this->puedeVerMontos($request))]);
    }

    public function constancia(Request $request, int $matricula): Response
    {
        $modelo = Matricula::withTrashed()
            ->with(['estudiante', 'curso', 'convocatoria.horarios', 'obligacionPago.transacciones'])
            ->findOrFail($matricula);

        $obligacion = $modelo->obligacionPago;
        $saldos = $obligacion === null ? null : app(GestionPagos::class)->saldos($obligacion);

        $dias = [1 => 'Lun', 2 => 'Mar', 3 => 'Mié', 4 => 'Jue', 5 => 'Vie', 6 => 'Sáb', 7 => 'Dom'];
        $horarios = [];
        if ($modelo->convocatoria !== null) {
            foreach ($modelo->convocatoria->horarios->sortBy(['dia_semana', 'hora_inicio']) as $h) {
                $dia = $dias[(int) $h->dia_semana] ?? 'Día '.$h->dia_semana;
                $horarios[] = $dia.' '.substr((string) $h->hora_inicio, 0, 5).'–'.substr((string) $h->hora_fin, 0, 5);
            }
        }

        $qrPayload = sprintf('HORUS-MAT-%d|%s|%s', $modelo->id, (string) $modelo->estado, $modelo->curso->codigo ?? '');
        $qrDataUri = (new \chillerlan\QRCode\QRCode)->render($qrPayload);

        AuditLog::record(
            'matricula_constancia_pdf',
            Matricula::class,
            $modelo->id,
            ['curso_id' => $modelo->curso_id],
            AuditoriaAcademica::actorDe($request),
        );

        $pdf = Pdf::loadView('pdf.constancia-matricula', [
            'matricula' => $modelo,
            'saldos' => $saldos,
            'horarios' => $horarios,
            'qrDataUri' => $qrDataUri,
            'mostrarMontos' => $this->puedeVerMontos($request),
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
        ]);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"constancia-matricula-{$modelo->id}.pdf\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function store(StoreMatriculaRequest $request): JsonResponse
    {
        $matricula = $this->gestion->crear($request->validated(), AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'La matrícula se registró correctamente.',
            'data' => $this->detalle($matricula->refresh()->load(['estudiante', 'curso', 'convocatoria', 'obligacionPago.transacciones']), false, $this->puedeVerMontos($request)),
        ], 201);
    }

    public function update(UpdateMatriculaRequest $request, Matricula $matricula): JsonResponse
    {
        $actualizada = $this->gestion->actualizar(
            $matricula,
            $request->validated(),
            $request->user(),
            AuditoriaAcademica::actorDe($request),
        );

        return response()->json([
            'message' => 'La matrícula se actualizó correctamente.',
            'data' => $this->detalle($actualizada->refresh()->load(['estudiante', 'curso', 'convocatoria', 'obligacionPago.transacciones']), false, $this->puedeVerMontos($request)),
        ]);
    }

    /** Asigna o limpia la etiqueta operativa fija de una matrícula. */
    public function etiqueta(Request $request, int $matricula): JsonResponse
    {
        $datos = $request->validate([
            'etiqueta' => ['nullable', 'string', 'in:factura,becado,seguimiento,empresa'],
        ]);

        $modelo = Matricula::query()->findOrFail($matricula);
        $anterior = $modelo->getAttribute('etiqueta');
        $nueva = $datos['etiqueta'] ?? null;
        $modelo->setAttribute('etiqueta', $nueva);
        $modelo->save();

        \App\Models\AuditLog::record(
            'matricula_etiqueta_actualizada',
            Matricula::class,
            $modelo->id,
            ['anterior' => $anterior, 'nueva' => $nueva],
            $request->user()?->id,
        );

        return response()->json([
            'message' => 'Etiqueta actualizada.',
            'data' => ['etiqueta' => $modelo->getAttribute('etiqueta')],
        ]);
    }

    /** Crea o devuelve el enlace de encuesta post-clase de la matrícula. */
    public function encuesta(int $matricula): JsonResponse
    {
        $modelo = Matricula::query()->findOrFail($matricula);
        abort_if($modelo->estado === 'anulada', 409, 'No se puede generar encuesta para una matrícula anulada.');
        abort_if($modelo->convocatoria_id === null, 422, 'La matrícula debe pertenecer a una convocatoria.');

        $encuesta = \App\Models\EncuestaCurso::query()->where('matricula_id', $modelo->id)->first();
        if ($encuesta === null) {
            $encuesta = new \App\Models\EncuestaCurso();
            $encuesta->identificador = (string) \Illuminate\Support\Str::uuid();
            $encuesta->matricula_id = $modelo->id;
            $encuesta->convocatoria_id = (int) $modelo->convocatoria_id;
            $encuesta->save();
        }

        return response()->json([
            'data' => [
                'identificador' => $encuesta->identificador,
                'respondida' => $encuesta->respondida_at !== null,
            ],
        ]);
    }

    public function anular(Request $request, Matricula $matricula): JsonResponse
    {
        $datos = $request->validate(
            ['motivo' => ['required', 'string', 'min:3', 'max:200', new \App\Rules\TextoSeguro]],
            [
                'motivo.required' => 'Indica el motivo de anulación.',
                'motivo.min' => 'El motivo debe tener al menos 3 caracteres.',
                'motivo.max' => 'El motivo no puede superar los 200 caracteres.',
            ],
        );

        $this->gestion->anular($matricula, AuditoriaAcademica::actorDe($request), (string) $datos['motivo']);

        return response()->json(['message' => 'La matrícula se anuló correctamente.']);
    }

    public function destroy(Request $request, Matricula $matricula): JsonResponse
    {
        $datos = $request->validate(
            ['motivo' => ['required', 'string', 'min:3', 'max:200', new \App\Rules\TextoSeguro]],
            [
                'motivo.required' => 'Indica el motivo de eliminación.',
                'motivo.min' => 'El motivo debe tener al menos 3 caracteres.',
                'motivo.max' => 'El motivo no puede superar los 200 caracteres.',
            ],
        );

        $this->gestion->eliminar($matricula, AuditoriaAcademica::actorDe($request), (string) $datos['motivo']);

        return response()->json(['message' => 'La matrícula se eliminó correctamente.']);
    }

    public function restaurar(Request $request, int $matricula): JsonResponse
    {
        $this->gestion->restaurar($matricula, AuditoriaAcademica::actorDe($request));

        return response()->json(['message' => 'La matrícula se restauró correctamente.']);
    }

    /** Opciones del selector de estudiantes: `q` y `contexto` (`crear` o `editar`). */
    public function opcionesEstudiantes(Request $request): JsonResponse
    {
        $contexto = $this->contextoDeOpciones($request, [OpcionesMatricula::CREAR, OpcionesMatricula::EDITAR]);

        return response()->json(['data' => OpcionesMatricula::estudiantes($contexto, ListFilter::text($request, 'q'))]);
    }

    /** Opciones del selector de cursos: `q` y `contexto` (`crear`, `editar` o `filtro`). */
    public function opcionesCursos(Request $request): JsonResponse
    {
        $contexto = $this->contextoDeOpciones($request, OpcionesMatricula::CONTEXTOS);

        return response()->json(['data' => OpcionesMatricula::cursos($contexto, ListFilter::text($request, 'q'))]);
    }

    /**
     * Exportación Excel (XLSX) con los mismos filtros del listado, columnas, protección contra fórmulas y auditoría.
     */
    public function exportar(Request $request): BinaryFileResponse
    {
        $actor = AuditoriaAcademica::actorDe($request);
        [$query, $filtros] = $this->consultaFiltrada($request);
        $matriculas = $query->orderBy('id');
        $mostrarMontos = $this->puedeVerMontos($request);
        $nombreArchivo = 'matriculas_'.now()->format('Ymd_His').'.xlsx';

        AuditoriaAcademica::registrarExportacionMatriculas(
            $nombreArchivo,
            $filtros['estado'] !== '' ? $filtros['estado'] : null,
            $filtros['curso_id'],
            $filtros['eliminados'],
            $filtros['busqueda'] !== '',
            $actor,
        );

        $archivo = tempnam(sys_get_temp_dir(), 'horus_mat_xlsx_');
        if ($archivo === false) {
            throw new RuntimeException('No se pudo crear el archivo temporal XLSX de matrículas.');
        }

        $previousCache = Settings::getCache();
        $cache = new SpreadsheetCellCache;
        $spreadsheet = null;
        try {
            Settings::setCache($cache);
            $spreadsheet = new Spreadsheet;
            Settings::setCache($previousCache);
            $sheet = $spreadsheet->getActiveSheet();
            $cabeceras = ['ID', 'DNI', 'Estudiante', 'Curso', 'Código Curso', 'Fecha', 'Estado', 'Monto'];
            $anchos = EstiloExcelHorus::prepararHoja(
                $spreadsheet,
                $sheet,
                'Matrículas',
                'Listado de Matrículas',
                $cabeceras,
                'Listado exportado desde el panel administrativo',
            );

            $rowNumber = EstiloExcelHorus::FILA_DATOS_INICIO;
            $totalRegistros = 0;
            $totalMonto = 0.0;
            $estadosPorFila = [];

            $matriculas->chunk(500, function ($lote) use ($sheet, $mostrarMontos, &$rowNumber, &$anchos, &$totalRegistros, &$totalMonto, &$estadosPorFila): void {
                foreach ($lote as $matricula) {
                    $estadoLabel = match ($matricula->estado) {
                        'pendiente' => 'Pendiente',
                        'pagada' => 'Pagada',
                        'anulada' => 'Anulada',
                        default => $matricula->estado,
                    };
                    $monto = ! $mostrarMontos || $matricula->monto_pagado === null ? null : (float) $matricula->monto_pagado;
                    $fila = [
                        $matricula->id,
                        $matricula->estudiante?->dni,
                        trim(($matricula->estudiante->nombres ?? '').' '.($matricula->estudiante->apellidos ?? '')),
                        $matricula->curso?->nombre,
                        $matricula->curso?->codigo,
                        $matricula->fecha_matricula->format('d/m/Y'),
                        $estadoLabel,
                        $monto,
                    ];
                    SafeSpreadsheet::writeRow($sheet, $rowNumber, $fila);
                    EstiloExcelHorus::registrarAnchosFila($anchos, $fila);
                    $totalRegistros++;
                    if ($monto !== null) {
                        $totalMonto += $monto;
                    }
                    if ($totalRegistros <= 2500) {
                        $estadosPorFila[$rowNumber] = $estadoLabel;
                    }
                    $rowNumber++;
                }
            });

            EstiloExcelHorus::escribirKpis($sheet, count($cabeceras), [
                'Matrículas' => (string) $totalRegistros,
                ...($mostrarMontos ? ['Total pagado' => ConfiguracionSistema::monto($totalMonto)] : []),
            ]);

            EstiloExcelHorus::finalizarHoja(
                $sheet,
                count($cabeceras),
                $rowNumber - 1,
                $anchos,
                columnasCentradas: [1, 4, 5, 6],
                columnasMoneda: [7],
                columnasEntero: [0],
                indiceColumnaEstado: 6,
                estadosPorFila: $estadosPorFila,
                incluirFilaTotales: $mostrarMontos,
            );

            $writer = new Xlsx($spreadsheet);
            $writer->setPreCalculateFormulas(false);
            $writer->save($archivo);

            $zip = new ZipArchive;
            if ($zip->open($archivo, ZipArchive::CHECKCONS) !== true) {
                throw new RuntimeException('No se pudo completar el archivo XLSX de matrículas.');
            }
            try {
                if ($zip->locateName('xl/worksheets/sheet1.xml') === false || $zip->locateName('xl/workbook.xml') === false) {
                    throw new RuntimeException('El archivo XLSX de matrículas está incompleto.');
                }
            } finally {
                $zip->close();
            }

            $temporal = new TemporaryExportFile($archivo, false);

            return response()->download($temporal, $nombreArchivo, [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Cache-Control' => 'no-store, private',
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

    /**
     * Mismos filtros que el listado y la exportación del Blade.
     *
     * @return array{0: Builder<Matricula>, 1: array{busqueda: string, estado: string, curso_id: int|null, convocatoria: string, estado_cobro: string, eliminados: bool}}
     */
    private function consultaFiltrada(Request $request): array
    {
        $query = Matricula::query()->with([
            'estudiante:id,dni,nombres,apellidos,email,telefono,deleted_at',
            'curso:id,codigo,nombre,precio,enlace_grupo_whatsapp,deleted_at',
            'convocatoria:id,identificador,codigo,deleted_at',
            'obligacionPago.transacciones',
        ]);

        $cursoId = $request->input('curso_id');
        // El BFF puede enviar el id como número en un cuerpo JSON: un filtro válido no debe ignorarse en silencio (la
        // exportación saldría sin acotar al curso).
        if (is_int($cursoId) && $cursoId > 0) {
            $cursoId = (string) $cursoId;
        }
        $convocatoriaInput = ListFilter::text($request, 'convocatoria', 36);
        $convocatoria = match (true) {
            $convocatoriaInput === 'sin_convocatoria' => 'sin_convocatoria',
            preg_match('/\A[0-9a-f-]{36}\z/i', $convocatoriaInput) === 1 => strtolower($convocatoriaInput),
            default => '',
        };
        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda'),
            'estado' => ListFilter::in($request, 'estado', self::ESTADOS_VALIDOS),
            'curso_id' => is_string($cursoId) && ctype_digit($cursoId) && strlen($cursoId) <= 18 ? (int) $cursoId : null,
            'convocatoria' => $convocatoria,
            'estado_cobro' => ListFilter::in($request, 'estado_cobro', ['pendiente', 'parcial', 'con_saldo', 'pagada', 'anulada', 'sin_obligacion']),
            'eliminados' => $request->boolean('eliminados'),
        ];

        if ($filtros['eliminados']) {
            $query->onlyTrashed();
        }
        if ($filtros['estado'] !== '') {
            $query->where('estado', $filtros['estado']);
        }
        if ($filtros['curso_id'] !== null) {
            $query->where('curso_id', $filtros['curso_id']);
        }
        if ($filtros['convocatoria'] === 'sin_convocatoria') {
            $query->whereNull('convocatoria_id');
        } elseif ($filtros['convocatoria'] !== '') {
            $conv = $filtros['convocatoria'];
            $query->whereHas('convocatoria', fn (Builder $c) => $c->where('identificador', $conv));
        }
        if ($filtros['estado_cobro'] !== '') {
            $sqlConfirmado = "(SELECT ROUND(COALESCE(SUM(CASE WHEN t.tipo = 'pago' THEN t.monto ELSE -t.monto END), 0), 2) FROM transacciones_pago t WHERE t.obligacion_pago_id = obligaciones_pago.id AND t.estado = 'confirmada')";
            $estadoCobro = $filtros['estado_cobro'];
            match ($estadoCobro) {
                'sin_obligacion' => $query->whereDoesntHave('obligacionesPago'),
                'anulada' => $query->whereDoesntHave('obligacionPago')
                    ->whereHas('obligacionesPago', fn (Builder $q) => $q->where('estado', 'anulada')),
                default => $query->whereHas('obligacionPago', function (Builder $q) use ($estadoCobro, $sqlConfirmado): void {
                    match ($estadoCobro) {
                        'pendiente' => $q->whereRaw("{$sqlConfirmado} <= 0"),
                        'pagada' => $q->whereRaw("{$sqlConfirmado} >= ROUND(obligaciones_pago.monto_total, 2)"),
                        'parcial' => $q->whereRaw("{$sqlConfirmado} > 0 AND {$sqlConfirmado} < ROUND(obligaciones_pago.monto_total, 2)"),
                        'con_saldo' => $q->whereRaw("{$sqlConfirmado} < ROUND(obligaciones_pago.monto_total, 2)"),
                        default => null,
                    };
                }),
            };
        }
        if ($filtros['busqueda'] !== '') {
            $busqueda = $filtros['busqueda'];
            $query->where(function (Builder $query) use ($busqueda): void {
                $query->whereHas('estudiante', function (Builder $estudiante) use ($busqueda): void {
                    BusquedaLike::contiene($estudiante, ['dni', 'nombres', 'apellidos'], $busqueda);
                })->orWhereHas('curso', function (Builder $curso) use ($busqueda): void {
                    BusquedaLike::contiene($curso, ['codigo', 'nombre'], $busqueda);
                })->orWhereHas('convocatoria', function (Builder $convocatoria) use ($busqueda): void {
                    BusquedaLike::contiene($convocatoria, ['codigo'], $busqueda);
                });
                if (preg_match('/\A#?(\d{1,18})\z/', $busqueda, $coincidencia) === 1) {
                    $query->orWhere('matriculas.id', (int) $coincidencia[1]);
                }
            });
        }

        return [$query, $filtros];
    }

    /**
     * @param  list<string>  $permitidos
     */
    private function contextoDeOpciones(Request $request, array $permitidos): string
    {
        $contexto = $request->query('contexto');
        abort_unless(is_string($contexto) && in_array($contexto, $permitidos, true), 422, 'Contexto no válido.');

        $permiso = match ($contexto) {
            OpcionesMatricula::CREAR => 'matriculas.crear',
            OpcionesMatricula::EDITAR => 'matriculas.editar',
            default => 'matriculas.ver',
        };
        abort_unless($request->user()?->can($permiso) === true, 403);

        return $contexto;
    }

    /** Los importes de una matrícula (pagado y saldo) solo salen con `pagos.ver`; el estado del cobro sí se informa. */
    private function puedeVerMontos(Request $request): bool
    {
        return $request->user()?->can('pagos.ver') === true;
    }

    /** @return array<string, mixed> */
    private static function resumen(Matricula $matricula, bool $mostrarMontos): array
    {
        $estudiante = $matricula->estudiante;
        $curso = $matricula->curso;
        $convocatoria = $matricula->convocatoria;
        $obligacion = $matricula->relationLoaded('obligacionPago') ? $matricula->obligacionPago : null;
        $estadoCobro = 'sin_obligacion';
        $saldoCobro = null;

        if ($obligacion !== null) {
            $saldos = app(GestionPagos::class)->saldos($obligacion);
            $estadoCobro = match (true) {
                $saldos['confirmado'] >= $saldos['total'] => 'pagada',
                $saldos['confirmado'] > 0 => 'parcial',
                default => 'pendiente',
            };
            $saldoCobro = $mostrarMontos ? GestionPagos::formato($saldos['saldo']) : null;
        }

        return [
            'id' => $matricula->id,
            'estudiante' => $estudiante === null ? null : [
                'id' => $estudiante->id,
                'dni' => $estudiante->dni,
                'nombre' => trim($estudiante->nombres.' '.$estudiante->apellidos),
                'email' => $estudiante->email,
                'telefono' => $estudiante->telefono,
                'eliminado' => $estudiante->trashed(),
            ],
            'curso' => $curso === null ? null : [
                'id' => $curso->id,
                'codigo' => $curso->codigo,
                'nombre' => $curso->nombre,
                'precio' => GestionPagos::formato(GestionPagos::leer($curso->precio)),
                'enlace_grupo_whatsapp' => $matricula->estado !== 'anulada' ? \App\Models\Curso::enlaceGrupoVisible($curso->enlace_grupo_whatsapp) : null,
                'eliminado' => $curso->trashed(),
            ],
            'convocatoria' => $convocatoria === null ? null : [
                'identificador' => $convocatoria->identificador,
                'codigo' => $convocatoria->codigo,
            ],
            'estado' => $matricula->estado,
            'etiqueta' => $matricula->getAttribute('etiqueta'),
            'estado_cobro' => $estadoCobro,
            'obligacion_identificador' => $obligacion?->identificador,
            'saldo_cobro' => $saldoCobro,
            'fecha' => $matricula->fecha_matricula->toDateString(),
            'monto_pagado' => $mostrarMontos ? $matricula->monto_pagado : null,
            'eliminado' => $matricula->trashed(),
        ];
    }

    /** @return array<string, mixed> */
    private function detalle(Matricula $matricula, bool $conHistorial, bool $mostrarMontos): array
    {
        $datos = [
            ...self::resumen($matricula, $mostrarMontos),
            'observaciones' => $matricula->observaciones,
            'motivo_anulacion' => $matricula->motivo_anulacion,
            'curso_cupos_disponibles' => $matricula->curso?->cupos_disponibles,
            'creado_en' => $matricula->created_at?->toIso8601String(),
            'actualizado_en' => $matricula->updated_at?->toIso8601String(),
        ];

        if ($conHistorial) {
            $datos['historial'] = $this->historial($matricula);
        }

        return $datos;
    }

    /**
     * Historial de la matrícula a partir de su auditoría. Minimizado para quien ve matrículas (no requiere
     * `auditoria.ver`): acción, fecha, autor, efecto sobre el cupo, nombres de los campos cambiados y la
     * transición de estado. Nunca IP, montos anteriores ni observaciones.
     *
     * @return list<array<string, mixed>>
     */
    private function historial(Matricula $matricula): array
    {
        return array_values(AuditLog::query()
            ->with('user:id,name')
            ->where('model_type', Matricula::class)
            ->where('model_id', $matricula->id)
            ->whereIn('action', self::ACCIONES_HISTORIAL)
            ->latest('created_at')
            ->latest('id')
            ->limit(50)
            ->get()
            ->map(function (AuditLog $registro): array {
                $cambios = $registro->redactedChanges();
                $antes = is_array($cambios['antes'] ?? null) ? $cambios['antes'] : [];
                $despues = is_array($cambios['despues'] ?? null) ? $cambios['despues'] : [];
                $valores = is_array($cambios['valores'] ?? null) ? $cambios['valores'] : [];
                $campos = is_array($cambios['campos'] ?? null) ? array_values(array_filter($cambios['campos'], 'is_string')) : [];

                return [
                    'id' => $registro->id,
                    'accion' => $registro->action,
                    'fecha' => $registro->created_at->toIso8601String(),
                    'usuario' => $registro->user?->name,
                    'efecto_cupo' => is_string($cambios['efecto_cupo'] ?? null) ? $cambios['efecto_cupo'] : null,
                    'campos' => $campos,
                    'estado_anterior' => match (true) {
                        is_string($antes['estado'] ?? null) => $antes['estado'],
                        is_string($cambios['estado_anterior'] ?? null) => $cambios['estado_anterior'],
                        default => null,
                    },
                    'estado_nuevo' => match (true) {
                        is_string($despues['estado'] ?? null) => $despues['estado'],
                        is_string($valores['estado'] ?? null) => $valores['estado'],
                        is_string($cambios['estado_nuevo'] ?? null) => $cambios['estado_nuevo'],
                        is_string($cambios['estado'] ?? null) => $cambios['estado'],
                        default => null,
                    },
                ];
            })
            ->all());
    }
}
