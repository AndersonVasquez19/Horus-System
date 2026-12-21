<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreEstudianteRequest;
use App\Http\Requests\UpdateEstudianteRequest;
use App\Models\AuditLog;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Services\GestionEstudiantes;
use App\Services\GestionPagos;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\HoraLocal;
use App\Support\ListFilter;
use App\Support\Panel\ExportacionListado;
use App\Support\Panel\ExportacionPdfListado;
use App\Support\Panel\HistorialAuditoria;
use App\Support\Panel\Listado;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Estudiantes del panel académico. Mismos permisos, Form Requests y reglas que Admin\EstudianteController:
 * las escrituras pasan por {@see GestionEstudiantes} (transacción, bloqueo y auditoría).
 */
final class EstudianteController extends Controller implements HasMiddleware
{
    public const ESTADOS = ['activo', 'inactivo'];

    /** Acciones de auditoría que forman el historial de un estudiante. */
    private const ACCIONES_HISTORIAL = ['estudiante_creado', 'estudiante_actualizado', 'estudiante_eliminado', 'estudiante_restaurado'];

    private const ORDENABLES = [
        'apellidos' => 'apellidos',
        'nombres' => 'nombres',
        'dni' => 'dni',
        'creado' => 'created_at',
    ];

    public function __construct(private readonly GestionEstudiantes $gestion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:estudiantes.ver', only: ['index', 'show', 'exportar', 'exportarPdf', 'historialPdf']),
            new Middleware('permission:matriculas.ver', only: ['historialPdf']),
            // Llevan documento y contacto de los estudiantes: además de ver, exigen `matriculas.exportar-listas` (solo admin por defecto).
            new Middleware('permission:matriculas.exportar-listas', only: ['historialPdf']),
            new Middleware('permission:estudiantes.crear', only: ['store']),
            new Middleware('permission:estudiantes.editar', only: ['update']),
            new Middleware('permission:estudiantes.eliminar', only: ['destroy']),
            new Middleware('permission:estudiantes.restaurar', only: ['restaurar']),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        [$query, $filtros, $orden] = $this->consultaFiltrada($request);

        return Listado::responder(
            Listado::paginar($query, $request),
            fn (Estudiante $estudiante): array => self::resumen($estudiante),
            $orden,
            $filtros,
        );
    }

    public function exportar(Request $request): BinaryFileResponse
    {
        [$query, $filtros] = $this->consultaFiltrada($request);
        $filas = $query->cursor()->map(fn (Estudiante $e): array => [
            $e->id,
            $e->dni,
            $e->apellidos,
            $e->nombres,
            $e->email,
            $e->telefono,
            ucfirst((string) $e->estado),
            $e->created_at?->format('Y-m-d'),
        ]);

        return ExportacionListado::responder(
            'estudiantes',
            'Estudiantes',
            ExportacionListado::formato($request),
            ['ID', 'DNI', 'Apellidos', 'Nombres', 'Correo', 'Teléfono', 'Estado', 'Registrado'],
            $filas,
            'estudiantes_exportados',
            Estudiante::class,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'eliminados' => $filtros['eliminados'], 'con_busqueda' => $filtros['busqueda'] !== ''],
        );
    }

    public function exportarPdf(Request $request): Response
    {
        [$query, $filtros] = $this->consultaFiltrada($request);
        $totalReal = (clone $query)->count();
        $estudiantes = $query->limit(ExportacionPdfListado::MAX_FILAS)->get();

        $filas = array_values($estudiantes->map(fn (Estudiante $e): array => [
            $e->dni,
            trim($e->apellidos.', '.$e->nombres),
            $e->email ?? '—',
            $e->telefono ?? '—',
            ucfirst((string) $e->estado),
            $e->created_at?->format('d/m/Y') ?? '—',
        ])->all());

        $activos = $estudiantes->where('estado', 'activo')->count();

        return ExportacionPdfListado::responder(
            'estudiantes',
            'Padrón de Estudiantes',
            'Estudiantes registrados según los filtros aplicados',
            ['DNI', 'Apellidos y nombres', 'Correo', 'Teléfono', 'Estado', 'Registrado'],
            $filas,
            ['center', 'left', 'left', 'center', 'center', 'center'],
            'estudiantes_pdf_exportados',
            Estudiante::class,
            null,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'eliminados' => $filtros['eliminados'], 'con_busqueda' => $filtros['busqueda'] !== ''],
            kpis: [
                'Total estudiantes' => (string) $totalReal,
                'Activos (en vista)' => (string) $activos,
            ],
            indiceEstado: 4,
            totalReal: $totalReal,
        );
    }

    /** @return array{0: Builder<Estudiante>, 1: array{busqueda: string, estado: string, eliminados: bool}, 2: string} */
    private function consultaFiltrada(Request $request): array
    {
        $query = Estudiante::query();

        $eliminados = $request->boolean('eliminados');
        if ($eliminados) {
            $query->onlyTrashed();
        }

        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda'),
            'estado' => ListFilter::in($request, 'estado', self::ESTADOS),
            'eliminados' => $eliminados,
        ];

        BusquedaLike::contiene($query, ['dni', 'nombres', 'apellidos', 'telefono'], $filtros['busqueda']);
        if ($filtros['estado'] !== '') {
            $query->where('estado', $filtros['estado']);
        }

        $orden = Listado::ordenar($query, $request, self::ORDENABLES, 'apellidos');
        if (ltrim($orden, '-') === 'apellidos') {
            $query->reorder()
                ->orderBy('apellidos', str_starts_with($orden, '-') ? 'desc' : 'asc')
                ->orderBy('nombres', str_starts_with($orden, '-') ? 'desc' : 'asc')
                ->orderBy('id', str_starts_with($orden, '-') ? 'desc' : 'asc');
        }

        return [$query, $filtros, $orden];
    }

    public function show(Request $request, int $estudiante): JsonResponse
    {
        $modelo = Estudiante::withTrashed()->findOrFail($estudiante);

        return response()->json(['data' => $this->detalle(
            $modelo,
            $request->user()?->can('matriculas.ver') === true,
            $request->user()?->can('pagos.ver') === true,
        )]);
    }

    /** Descarga el historial académico del estudiante en PDF. */
    public function historialPdf(Request $request, int $estudiante): Response
    {
        $modelo = Estudiante::withTrashed()->findOrFail($estudiante);
        $matriculas = Matricula::query()
            ->where('estudiante_id', $modelo->id)
            ->with(['curso:id,codigo,nombre', 'convocatoria:id,codigo'])
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Matricula $m): array => [
                'id' => $m->id,
                'curso' => $m->curso ? ($m->curso->codigo.' · '.$m->curso->nombre) : '—',
                'edicion' => $m->convocatoria?->codigo,
                'fecha' => $m->fecha_matricula->format('d/m/Y'),
                'estado' => (string) $m->estado,
            ])
            ->all();

        AuditLog::record(
            'estudiante_historial_pdf_exportado',
            Estudiante::class,
            $modelo->id,
            ['total_matriculas' => count($matriculas)],
            $request->user()?->id,
        );

        $pdf = Pdf::loadView('pdf.historial-estudiante', [
            'estudiante' => $modelo,
            'matriculas' => $matriculas,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
        ]);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"historial-estudiante-{$modelo->dni}.pdf\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function store(StoreEstudianteRequest $request): JsonResponse
    {
        $estudiante = $this->gestion->crear($request->validated(), AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'El estudiante se registró correctamente.',
            'data' => $this->detalle($estudiante->refresh(), false),
        ], 201);
    }

    public function update(UpdateEstudianteRequest $request, Estudiante $estudiante): JsonResponse
    {
        $actualizado = $this->gestion->actualizar($estudiante, $request->validated(), AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'Los datos del estudiante se actualizaron correctamente.',
            'data' => $this->detalle(
                $actualizado->refresh(),
                $request->user()?->can('matriculas.ver') === true,
                $request->user()?->can('pagos.ver') === true,
            ),
        ]);
    }

    public function destroy(Request $request, Estudiante $estudiante): JsonResponse
    {
        $vigentes = $this->gestion->eliminar($estudiante, AuditoriaAcademica::actorDe($request));

        if ($vigentes > 0) {
            abort(409, GestionEstudiantes::mensajeMatriculasVigentes($vigentes));
        }

        return response()->json(['message' => 'El estudiante se eliminó correctamente.']);
    }

    public function restaurar(Request $request, int $estudiante): JsonResponse
    {
        $restaurado = $this->gestion->restaurar($estudiante, AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'El estudiante se restauró correctamente.',
            'data' => self::resumen($restaurado),
        ]);
    }

    /** @return array<string, mixed> */
    private static function resumen(Estudiante $estudiante): array
    {
        return [
            'id' => $estudiante->id,
            'dni' => $estudiante->dni,
            'nombres' => $estudiante->nombres,
            'apellidos' => $estudiante->apellidos,
            'email' => $estudiante->email,
            'telefono' => $estudiante->telefono,
            'estado' => $estudiante->estado,
            'eliminado' => $estudiante->trashed(),
            'creado_en' => $estudiante->created_at?->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    private function detalle(Estudiante $estudiante, bool $conMatriculas, bool $conPagos = false): array
    {
        $nacimiento = $estudiante->getAttribute('fecha_nacimiento');
        $datos = [
            ...self::resumen($estudiante),
            'fecha_nacimiento' => $nacimiento instanceof CarbonInterface ? $nacimiento->toDateString() : null,
            'direccion' => $estudiante->direccion,
            'actualizado_en' => $estudiante->updated_at?->toIso8601String(),
            'historial' => HistorialAuditoria::de(Estudiante::class, $estudiante->id, self::ACCIONES_HISTORIAL),
        ];

        // Las matrículas solo con `matriculas.ver` y los importes/saldos solo con `pagos.ver`.
        if ($conMatriculas) {
            $relaciones = [
                'curso:id,codigo,nombre,enlace_grupo_whatsapp,deleted_at',
                // También una edición eliminada: la matrícula sigue perteneciendo a ella.
                'convocatoria' => fn ($q) => $q->withTrashed()->select(['id', 'identificador', 'codigo', 'deleted_at']),
            ];
            if ($conPagos) {
                $relaciones[] = 'obligacionPago.transacciones';
            }
            $pagosService = $conPagos ? app(GestionPagos::class) : null;

            $datos['matriculas'] = $estudiante->matriculas()
                ->with($relaciones)
                ->latest('fecha_matricula')
                ->latest('id')
                ->get(['id', 'curso_id', 'convocatoria_id', 'estudiante_id', 'estado', 'fecha_matricula'])
                ->map(function (Matricula $matricula) use ($conPagos, $pagosService): array {
                    $fila = [
                        'id' => $matricula->id,
                        'curso' => $matricula->curso === null ? null : [
                            'id' => $matricula->curso->id,
                            'codigo' => $matricula->curso->codigo,
                            'nombre' => $matricula->curso->nombre,
                            'enlace_grupo_whatsapp' => $matricula->estado !== 'anulada' ? \App\Models\Curso::enlaceGrupoVisible($matricula->curso->enlace_grupo_whatsapp) : null,
                        ],
                        'convocatoria' => $matricula->convocatoria === null ? null : [
                            'identificador' => $matricula->convocatoria->identificador,
                            'codigo' => $matricula->convocatoria->codigo,
                            'eliminada' => $matricula->convocatoria->trashed(),
                        ],
                        'estado' => $matricula->estado,
                        'fecha' => $matricula->fecha_matricula->toDateString(),
                    ];

                    if ($conPagos && $pagosService !== null) {
                        $obligacion = $matricula->obligacionPago;
                        if ($obligacion === null) {
                            $fila['estado_cobro'] = 'sin_obligacion';
                            $fila['monto_total'] = null;
                            $fila['pagado'] = null;
                            $fila['saldo'] = null;
                        } else {
                            $saldos = $pagosService->saldos($obligacion);
                            $saldoReal = max(0, $saldos['total'] - $saldos['confirmado']);
                            $fila['estado_cobro'] = $saldoReal === 0 ? 'pagada' : ($saldos['confirmado'] > 0 ? 'parcial' : 'pendiente');
                            $fila['monto_total'] = GestionPagos::formato($saldos['total']);
                            $fila['pagado'] = GestionPagos::formato($saldos['confirmado']);
                            $fila['saldo'] = GestionPagos::formato($saldoReal);
                        }
                    }

                    return $fila;
                })
                ->all();
        }

        return $datos;
    }
}
