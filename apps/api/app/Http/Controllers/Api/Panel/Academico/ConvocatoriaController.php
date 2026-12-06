<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\GuardarConvocatoriaRequest;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Matricula;
use App\Models\User;
use App\Services\GestionConvocatorias;
use App\Services\GestionPagos;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\Entrada;
use App\Support\HoraLocal;
use App\Support\ListFilter;
use App\Support\Panel\ExportacionListado;
use App\Support\Panel\ExportacionPdfListado;
use App\Support\Panel\Listado;
use App\Support\Panel\PrecondicionesPanel;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;

/**
 * Convocatorias y horarios del panel académico. El permiso de cada acción lo declara este controlador
 * (`convocatorias.ver|crear|editar|cerrar`); toda escritura pasa por {@see GestionConvocatorias} y la revisión llega en
 * `_revision` ({@see PrecondicionesPanel}). Los horarios se sustituyen juntos y avanzan la revisión de la convocatoria.
 */
final class ConvocatoriaController extends Controller implements HasMiddleware
{

    private const ORDENABLES = ['inicio' => 'fecha_inicio', 'codigo' => 'codigo', 'creado' => 'created_at'];

    public function __construct(
        private readonly GestionConvocatorias $gestion,
        private readonly GestionPagos $pagos,
    ) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:convocatorias.ver', only: ['index', 'show', 'exportar', 'exportarPdf', 'encuestas']),
            new Middleware('permission:matriculas.ver', only: ['listaAulaPdf', 'matriculadosExcel']),
            // Llevan documento y contacto de los estudiantes: además de ver, exigen `matriculas.exportar-listas` (solo admin por defecto).
            new Middleware('permission:matriculas.exportar-listas', only: ['listaAulaPdf', 'matriculadosExcel']),
            new Middleware('permission:convocatorias.crear', only: ['store', 'siguiente']),
            // `estado` exige además `convocatorias.cerrar` para cerrar o cancelar: lo comprueba el servicio.
            new Middleware('permission:convocatorias.editar|convocatorias.cerrar', only: ['estado']),
            new Middleware('permission:convocatorias.editar', only: ['update', 'horarios']),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        [$consulta, $filtros, $orden] = $this->consultaFiltrada($request);

        $respuesta = Listado::responder(Listado::paginar($consulta, $request), fn (Convocatoria $c): array => $this->resumen($c), $orden, $filtros);
        $contenido = Listado::contenido($respuesta);
        $contenido['meta']['cursos'] = Curso::query()
            ->orderBy('nombre')
            ->limit(500)
            ->get(['id', 'codigo', 'nombre'])
            ->map(fn (Curso $c): array => ['id' => $c->id, 'codigo' => $c->codigo, 'nombre' => $c->nombre])
            ->all();

        return response()->json($contenido);
    }

    public function exportar(Request $request): BinaryFileResponse
    {
        [$consulta, $filtros] = $this->consultaFiltrada($request);
        // Una fila más que el máximo para que ExportacionListado detecte y avise el truncamiento.
        $filas = $consulta->limit(ExportacionListado::MAX_FILAS + 1)->get()->map(fn (Convocatoria $c): array => [
            $c->codigo,
            $c->nombre ?: ($c->curso->nombre ?? $c->codigo),
            $c->curso ? $c->curso->codigo.' · '.$c->curso->nombre : null,
            $c->modalidad,
            $c->fecha_inicio->toDateString(),
            $c->fecha_fin->toDateString(),
            $c->cupos_disponibles,
            $c->cupos_maximos,
            ucfirst(str_replace('_', ' ', (string) $c->estado)),
        ]);

        return ExportacionListado::responder(
            'convocatorias',
            'Convocatorias',
            ExportacionListado::formato($request),
            ['Código', 'Nombre', 'Curso', 'Modalidad', 'Inicio', 'Fin', 'Cupos disponibles', 'Cupos máximos', 'Estado'],
            $filas,
            'convocatorias_exportadas',
            Convocatoria::class,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'con_busqueda' => $filtros['busqueda'] !== ''],
        );
    }

    public function exportarPdf(Request $request): Response
    {
        [$consulta, $filtros] = $this->consultaFiltrada($request);
        $totalReal = (clone $consulta)->count();
        $ediciones = $consulta->limit(ExportacionPdfListado::MAX_FILAS)->get();

        $filas = array_values($ediciones->map(fn (Convocatoria $c): array => [
            $c->codigo,
            $c->curso !== null ? $c->curso->nombre : ($c->nombre ?: $c->codigo),
            ucfirst((string) $c->modalidad),
            $c->fecha_inicio->format('d/m/Y'),
            $c->fecha_fin->format('d/m/Y'),
            ($c->cupos_maximos - $c->cupos_disponibles).' / '.$c->cupos_maximos,
            ucfirst(str_replace('_', ' ', (string) $c->estado)),
        ])->all());

        $abiertas = $ediciones->whereIn('estado', ['abierta', 'en_curso'])->count();

        return ExportacionPdfListado::responder(
            'convocatorias',
            'Listado de Convocatorias',
            'Programación académica filtrada',
            ['Código', 'Curso', 'Modalidad', 'Inicio', 'Fin', 'Cupos', 'Estado'],
            $filas,
            ['center', 'left', 'center', 'center', 'center', 'center', 'center'],
            'convocatorias_pdf_exportadas',
            Convocatoria::class,
            null,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'con_busqueda' => $filtros['busqueda'] !== ''],
            kpis: [
                'Total convocatorias' => (string) $totalReal,
                'Abiertas / en curso' => (string) $abiertas,
            ],
            indiceEstado: 6,
            totalReal: $totalReal,
        );
    }

    /** Exportación Excel de los estudiantes matriculados en la edición. */
    public function matriculadosExcel(Request $request, string $identificador): BinaryFileResponse
    {
        $convocatoria = $this->buscar($identificador);
        $matriculas = Matricula::query()
            ->where('convocatoria_id', $convocatoria->id)
            ->with('estudiante:id,dni,nombres,apellidos,telefono,email')
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id')
            ->limit(ExportacionListado::MAX_FILAS + 1)
            ->get();
        $mostrarMontos = $request->user()?->can('pagos.ver') === true;

        $filas = $matriculas->map(fn (Matricula $m): array => [
            $m->estudiante->dni ?? '—',
            $m->estudiante !== null ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
            $m->estudiante->telefono ?? '—',
            $m->estudiante->email ?? '—',
            $m->fecha_matricula->format('d/m/Y'),
            ucfirst((string) $m->estado),
            $mostrarMontos ? Entrada::decimal($m->monto_pagado) : '—',
        ]);

        return ExportacionListado::responder(
            'convocatoria-'.strtolower($convocatoria->codigo).'-matriculados',
            'Convocatoria '.$convocatoria->codigo,
            'xlsx',
            ['DNI', 'Estudiante', 'Teléfono', 'Correo', 'Fecha', 'Estado', 'Monto pagado'],
            $filas,
            'convocatoria_matriculados_exportados',
            Convocatoria::class,
            AuditoriaAcademica::actorDe($request),
            ['convocatoria_id' => $convocatoria->id, 'codigo' => $convocatoria->codigo],
        );
    }

    /** @return array{0: Builder<Convocatoria>, 1: array<string, mixed>, 2: string} */
    private function consultaFiltrada(Request $request): array
    {
        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda'),
            'estado' => ListFilter::in($request, 'estado', Convocatoria::ESTADOS),
            'vigentes' => $request->boolean('vigentes'),
            'atencion' => $request->boolean('atencion'),
            'curso_id' => ctype_digit(Entrada::texto($request->input('curso_id'))) ? Entrada::entero($request->input('curso_id')) : null,
            'desde' => ListFilter::date($request, 'desde'),
            'hasta' => ListFilter::date($request, 'hasta'),
        ];

        $consulta = Convocatoria::query()->with('curso:id,codigo,nombre');
        if ($filtros['busqueda'] !== '') {
            BusquedaLike::contiene($consulta, ['codigo', 'nombre'], $filtros['busqueda']);
        }
        if ($filtros['estado'] !== '') {
            $consulta->where('estado', $filtros['estado']);
        }
        if ($filtros['vigentes']) {
            $consulta->whereIn('estado', Convocatoria::VIGENTES);
        }
        if ($filtros['curso_id'] !== null) {
            $consulta->where('curso_id', $filtros['curso_id']);
        }
        if ($filtros['atencion']) {
            // Mismas dos situaciones que {@see self::avisos()}.
            [$hoy, $enUnaSemana] = $this->ventanaDeAtencion();
            $consulta->whereIn('estado', Convocatoria::MATRICULABLES)->where(function (Builder $q) use ($hoy, $enUnaSemana): void {
                $q->whereDate('fecha_fin', '<', $hoy)->orWhere(function (Builder $sinInscritos) use ($hoy, $enUnaSemana): void {
                    $sinInscritos->where('estado', 'abierta')
                        ->whereColumn('cupos_disponibles', '>=', 'cupos_maximos')
                        ->whereDate('fecha_inicio', '>=', $hoy)
                        ->whereDate('fecha_inicio', '<=', $enUnaSemana);
                });
            });
        }
        if ($filtros['desde'] !== '') {
            $consulta->whereDate('fecha_inicio', '>=', $filtros['desde']);
        }
        if ($filtros['hasta'] !== '') {
            $consulta->whereDate('fecha_inicio', '<=', $filtros['hasta']);
        }
        $orden = Listado::ordenar($consulta, $request, self::ORDENABLES, '-inicio');

        return [$consulta, $filtros, $orden];
    }

    public function show(Request $request, string $identificador): JsonResponse
    {
        return $this->detalle($this->buscar($identificador), 200, null, $request->user());
    }

    public function store(GuardarConvocatoriaRequest $request): JsonResponse
    {
        $convocatoria = $this->gestion->crear($request, $request->validated());
        $mensaje = $convocatoria->estado === 'abierta'
            ? 'Convocatoria abierta: ya puedes matricular estudiantes.'
            : 'Convocatoria guardada como borrador: abre inscripciones desde su ficha para poder matricular.';

        return $this->detalle($this->buscar($convocatoria->identificador), 201, $mensaje, $request->user());
    }

    public function update(GuardarConvocatoriaRequest $request, string $identificador): JsonResponse
    {
        PrecondicionesPanel::aplicar($request);
        $this->gestion->actualizar($request, $this->buscar($identificador)->identificador, $request->validated());

        return $this->detalle($this->buscar($identificador), 200, 'Los datos de la convocatoria se actualizaron.', $request->user());
    }

    public function estado(Request $request, string $identificador): JsonResponse
    {
        PrecondicionesPanel::aplicar($request);
        $datos = $request->validate(['estado' => ['required', 'string', Rule::in(Convocatoria::ESTADOS)]]);
        $this->gestion->cambiarEstado($request, $this->buscar($identificador)->identificador, $datos['estado']);

        return $this->detalle($this->buscar($identificador), 200, 'El estado de la convocatoria se actualizó.', $request->user());
    }

    /** Sustituye todos los bloques de horario. `horarios` puede ir vacío para quitarlos todos. */
    public function horarios(Request $request, string $identificador): JsonResponse
    {
        PrecondicionesPanel::aplicar($request);
        $datos = $request->validate([
            'horarios' => ['present', 'array', 'max:'.Convocatoria::MAX_HORARIOS],
            'horarios.*' => ['array:dia_semana,hora_inicio,hora_fin'],
            'horarios.*.dia_semana' => ['required', 'integer', 'between:1,7'],
            'horarios.*.hora_inicio' => ['required', 'date_format:H:i'],
            'horarios.*.hora_fin' => ['required', 'date_format:H:i'],
        ]);
        $horarios = array_values($datos['horarios']);
        foreach ($horarios as $i => $bloque) {
            if ($bloque['hora_fin'] <= $bloque['hora_inicio']) {
                throw ValidationException::withMessages(["horarios.{$i}.hora_fin" => 'La hora de fin debe ser posterior a la de inicio.']);
            }
        }
        $this->gestion->sustituirHorarios($request, $this->buscar($identificador)->identificador, $horarios);

        return $this->detalle($this->buscar($identificador), 200, 'El horario se actualizó.', $request->user());
    }

    /** Crea una nueva edición copiando estructura y horarios de la actual. */
    public function siguiente(Request $request, string $identificador): JsonResponse
    {
        $maxCupos = Entrada::entero(config('academico.cupos_maximos', 10));
        $comparaConInicio = is_string($request->input('fecha_inicio')) ? ['after_or_equal:fecha_inicio'] : [];
        $datos = $request->validate([
            // Mismos límites que al registrar o editar una edición (GuardarConvocatoriaRequest).
            'fecha_inicio' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01', 'before_or_equal:2035-12-31'],
            'fecha_fin' => ['required', 'date_format:Y-m-d', ...$comparaConInicio, 'before_or_equal:2035-12-31'],
            'nombre' => ['nullable', 'string', 'max:160', new \App\Rules\TextoSeguro],
            'cupos_maximos' => ['nullable', 'integer', 'min:1', 'max:'.$maxCupos],
            'abrir' => ['nullable', 'boolean'],
        ], [
            'fecha_inicio.required' => 'Indica la fecha de inicio.',
            'fecha_fin.required' => 'Indica la fecha de fin.',
            'fecha_fin.after_or_equal' => 'La fecha de fin debe ser igual o posterior al inicio.',
            'fecha_inicio.after_or_equal' => 'La fecha de inicio no puede ser anterior a 2020.',
            'fecha_inicio.before_or_equal' => 'La fecha de inicio no puede ser posterior a 2035.',
            'fecha_fin.before_or_equal' => 'La fecha de fin no puede ser posterior a 2035.',
            'nombre.not_regex' => 'El nombre no puede contener etiquetas HTML.',
            'cupos_maximos.max' => "El máximo permitido por edición es {$maxCupos} cupos.",
        ]);

        $origen = $this->buscar($identificador);
        $nueva = $this->gestion->abrirSiguiente($request, $origen->identificador, $datos);

        return $this->detalle($this->buscar($nueva->identificador), 201, 'La siguiente convocatoria se creó con los mismos horarios.', $request->user());
    }

    /** Lista imprimible de aula (PDF de 1 hoja) con los matriculados vigentes de la edición. */
    public function listaAulaPdf(Request $request, string $identificador): Response
    {
        $convocatoria = $this->buscar($identificador);
        $alumnos = Matricula::query()
            ->where('convocatoria_id', $convocatoria->id)
            ->where('estado', '!=', 'anulada')
            ->with('estudiante:id,dni,nombres,apellidos,telefono')
            ->get()
            ->sortBy(fn (Matricula $m): string => ($m->estudiante->apellidos ?? '').' '.($m->estudiante->nombres ?? ''))
            ->values()
            ->map(fn (Matricula $m): array => [
                'dni' => $m->estudiante->dni ?? '—',
                'nombre' => $m->estudiante ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
                'telefono' => $m->estudiante?->telefono,
            ])
            ->all();

        \App\Models\AuditLog::record(
            'convocatoria_lista_aula_exportada',
            Convocatoria::class,
            $convocatoria->id,
            ['codigo' => $convocatoria->codigo, 'total' => count($alumnos)],
            $request->user()?->id,
        );

        $pdf = Pdf::loadView('pdf.lista-aula', [
            'convocatoria' => $convocatoria,
            'alumnos' => $alumnos,
            'fecha' => \App\Support\HoraLocal::ahora()->format('d/m/Y H:i'),
        ]);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"lista-aula-{$convocatoria->codigo}.pdf\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /** Resumen agregado de encuestas post-clase de la edición. */
    public function encuestas(string $identificador): JsonResponse
    {
        $convocatoria = $this->buscar($identificador);
        $respondidas = \App\Models\EncuestaCurso::query()
            ->where('convocatoria_id', $convocatoria->id)
            ->whereNotNull('respondida_at')
            ->get();

        $conteos = [1 => 0, 2 => 0, 3 => 0];
        $sugerencias = [];
        foreach ($respondidas as $e) {
            $cal = (int) ($e->calificacion ?? 0);
            if (isset($conteos[$cal])) {
                $conteos[$cal]++;
            }
            if ($e->sugerencia_curso !== null && trim($e->sugerencia_curso) !== '') {
                $sugerencias[] = trim($e->sugerencia_curso);
            }
        }

        return response()->json([
            'data' => [
                ...app(\App\Services\SatisfaccionEncuestas::class)->resumen((int) $convocatoria->id),
                'total_respondidas' => $respondidas->count(),
                'triste' => $conteos[1],
                'normal' => $conteos[2],
                'feliz' => $conteos[3],
                'sugerencias' => array_values(array_unique($sugerencias)),
            ],
        ]);
    }

    private function buscar(string $identificador): Convocatoria
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);

        return Convocatoria::query()->with(['curso:id,codigo,nombre,enlace_grupo_whatsapp', 'horarios'])
            ->where('identificador', strtolower($identificador))->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function resumen(Convocatoria $c): array
    {
        return [
            'identificador' => $c->identificador,
            'codigo' => $c->codigo,
            'nombre' => $c->nombre ?? $c->curso?->nombre,
            'nombre_propio' => $c->nombre,
            'curso' => $c->curso === null ? null : ['id' => $c->curso->id, 'codigo' => $c->curso->codigo, 'nombre' => $c->curso->nombre],
            'modalidad' => $c->modalidad,
            'estado' => $c->estado,
            'fecha_inicio' => $c->fecha_inicio->toDateString(),
            'fecha_fin' => $c->fecha_fin->toDateString(),
            'cupos' => ['maximos' => $c->cupos_maximos, 'disponibles' => $c->cupos_disponibles, 'ocupados' => $c->cuposOcupados()],
            'avisos' => $this->avisos($c),
        ];
    }

    /** @return array{0: string, 1: string} hoy y dentro de siete días (calendario de Lima) */
    private function ventanaDeAtencion(): array
    {
        $hoy = HoraLocal::hoy();

        return [$hoy, CarbonImmutable::parse($hoy)->addDays(7)->toDateString()];
    }

    /** @return list<string> Situaciones de la edición que conviene revisar. */
    private function avisos(Convocatoria $c): array
    {
        if (! in_array($c->estado, Convocatoria::MATRICULABLES, true)) {
            return [];
        }
        [$hoy, $enUnaSemana] = $this->ventanaDeAtencion();
        if ($c->fecha_fin->toDateString() < $hoy) {
            return ['El periodo terminó y la convocatoria sigue sin cerrar.'];
        }
        $inicio = $c->fecha_inicio->toDateString();
        if ($c->estado === 'abierta' && $c->cuposOcupados() <= 0 && $inicio >= $hoy && $inicio <= $enUnaSemana) {
            return ['Sin matriculados y empieza en 7 días o menos.'];
        }

        return [];
    }

    private function detalle(Convocatoria $c, int $estado = 200, ?string $mensaje = null, ?User $usuario = null): JsonResponse
    {
        $datos = [
            ...$this->resumen($c),
            'curso' => $c->curso === null ? null : [
                'id' => $c->curso->id,
                'codigo' => $c->curso->codigo,
                'nombre' => $c->curso->nombre,
                'enlace_grupo_whatsapp' => \App\Models\Curso::enlaceGrupoVisible($c->curso->enlace_grupo_whatsapp),
            ],
            'horarios' => $c->horarios->map(fn ($h): array => [
                'dia_semana' => (int) $h->dia_semana,
                'hora_inicio' => substr((string) $h->hora_inicio, 0, 5),
                'hora_fin' => substr((string) $h->hora_fin, 0, 5),
            ])->all(),
            'creado_en' => $c->created_at?->toIso8601String(),
            'revision' => $c->etag(),
        ];

        if ($usuario?->can('matriculas.ver') === true) {
            $conPagos = $usuario->can('pagos.ver');
            $matriculas = Matricula::query()
                ->where('convocatoria_id', $c->id)
                ->with([
                    'estudiante:id,dni,nombres,apellidos,email,telefono,deleted_at',
                    ...($conPagos ? ['obligacionPago.transacciones'] : []),
                ])
                ->orderByDesc('id')
                ->get();

            $datos['matriculados'] = $matriculas->map(function (Matricula $m) use ($conPagos): array {
                $obligacion = null;
                if ($conPagos && $m->obligacionPago !== null) {
                    $s = $this->pagos->saldos($m->obligacionPago);
                    $estadoCobro = $s['confirmado'] <= 0 ? 'pendiente' : ($s['confirmado'] >= $s['total'] ? 'pagada' : 'parcial');
                    $obligacion = [
                        'identificador' => $m->obligacionPago->identificador,
                        'estado' => $estadoCobro,
                        'monto_total' => GestionPagos::formato($s['total']),
                        'pagado' => GestionPagos::formato($s['confirmado']),
                        'saldo' => GestionPagos::formato(max(0, $s['total'] - $s['confirmado'])),
                    ];
                }

                return [
                    'id' => $m->id,
                    'fecha' => $m->fecha_matricula->toDateString(),
                    'estado' => $m->estado,
                    'estudiante' => $m->estudiante === null ? null : [
                        'id' => $m->estudiante->id,
                        'dni' => $m->estudiante->dni,
                        'nombre' => trim($m->estudiante->nombres.' '.$m->estudiante->apellidos),
                        'email' => $m->estudiante->email,
                        'telefono' => $m->estudiante->telefono,
                    ],
                    'obligacion' => $obligacion,
                ];
            })->all();
        }

        return response()->json(array_filter(['message' => $mensaje, 'data' => $datos], fn ($valor): bool => $valor !== null), $estado)
            ->header('ETag', $c->etag())->header('Cache-Control', 'no-store, private');
    }
}
