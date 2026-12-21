<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCursoRequest;
use App\Http\Requests\UpdateCursoRequest;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\TransaccionPago;
use App\Services\CatalogoPublicoCursos;
use App\Services\GestionCursos;
use App\Services\GestionPagos;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\ConfiguracionSistema;
use App\Support\Entrada;
use App\Support\ListFilter;
use App\Support\Panel\ExportacionListado;
use App\Support\Panel\ExportacionPdfListado;
use App\Support\Panel\HistorialAuditoria;
use App\Support\Panel\Listado;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Cursos del panel académico (lectura). Mismos filtros y permisos que el listado Blade (`cursos.ver`).
 */
final class CursoController extends Controller implements HasMiddleware
{
    public const CATEGORIAS = ['tecnologia', 'educacion', 'salud', 'gestion', 'otros'];

    /** La ficha muestra hasta esta cantidad; `matriculas_activas` sigue siendo el total. */
    public const MAX_ESTUDIANTES_EN_FICHA = 100;

    public const ESTADOS = ['activo', 'inactivo', 'archivado'];

    public const MODALIDADES = ['presencial', 'semipresencial', 'virtual', 'hibrido'];

    /** Acciones de auditoría que forman el historial de un curso (incluida su ficha pública). */
    /** Ficha con lo necesario para saber si la web la muestra. */
    private const FICHA = 'publicacion:id,curso_id,publicada,vigente_desde,vigente_hasta,autorizado_por,autorizado_at';

    private const ACCIONES_HISTORIAL = [
        'curso_creado',
        'curso_actualizado',
        'curso_archivado',
        'curso_restaurado',
        'curso_publicado',
        'curso_despublicado',
        'curso_publicacion_borrador',
        'curso_publicacion_imagen_actualizada',
        'curso_publicacion_imagen_eliminada',
    ];

    private const ORDENABLES = [
        'nombre' => 'nombre',
        'codigo' => 'codigo',
        'precio' => 'precio',
        'duracion' => 'duracion_horas',
        // Cupos libres de sus convocatorias abiertas o en curso (el curso ya no tiene cupos propios). Se conserva la clave
        // `cupos_disponibles` como alias para enlaces guardados.
        'cupos_libres' => 'cupos_libres',
        'cupos_disponibles' => 'cupos_libres',
        'creado' => 'created_at',
    ];

    public function __construct(private readonly GestionCursos $gestion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:cursos.ver', only: ['index', 'show', 'exportar', 'exportarPdf', 'estudiantesExcel', 'estudiantesPdf']),
            new Middleware('permission:matriculas.ver', only: ['estudiantesExcel', 'estudiantesPdf']),
            // Llevan documento y contacto de los estudiantes: además de ver, exigen `matriculas.exportar-listas` (solo admin por defecto).
            new Middleware('permission:matriculas.exportar-listas', only: ['estudiantesExcel', 'estudiantesPdf']),
            new Middleware('permission:cursos.crear', only: ['store']),
            new Middleware('permission:cursos.editar', only: ['update']),
            new Middleware('permission:cursos.eliminar', only: ['destroy']),
            new Middleware('permission:cursos.restaurar', only: ['restaurar']),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        [$query, $filtros, $orden] = $this->consultaFiltrada($request);

        return Listado::responder(Listado::paginar($query, $request), fn (Curso $curso): array => self::resumen($curso), $orden, $filtros);
    }

    public function exportar(Request $request): BinaryFileResponse
    {
        [$query, $filtros] = $this->consultaFiltrada($request);
        $filas = $query->limit(ExportacionListado::MAX_FILAS + 1)->get()->map(fn (Curso $c): array => [
            $c->id,
            $c->codigo,
            $c->nombre,
            ucfirst((string) $c->categoria),
            ucfirst((string) $c->modalidad),
            $c->duracion_horas,
            (float) $c->precio,
            CatalogoPublicoCursos::diagnosticoDe($c, $c->publicacion)['visible'] ? 'Sí' : 'No',
            ucfirst((string) $c->estado),
        ]);

        return ExportacionListado::responder(
            'cursos',
            'Cursos',
            ExportacionListado::formato($request),
            ['ID', 'Código', 'Nombre', 'Categoría', 'Modalidad', 'Duración (h)', 'Precio (PEN)', 'Publicado', 'Estado'],
            $filas,
            'cursos_exportados',
            Curso::class,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'eliminados' => $filtros['eliminados'], 'con_busqueda' => $filtros['busqueda'] !== ''],
        );
    }

    public function exportarPdf(Request $request): Response
    {
        [$query, $filtros] = $this->consultaFiltrada($request);
        $totalReal = (clone $query)->count();
        $cursos = $query->limit(ExportacionPdfListado::MAX_FILAS)->get();

        $filas = array_values($cursos->map(fn (Curso $c): array => [
            $c->codigo,
            $c->nombre,
            ucfirst((string) $c->categoria),
            ucfirst((string) $c->modalidad),
            $c->duracion_horas.' h',
            ConfiguracionSistema::monto($c->precio),
            CatalogoPublicoCursos::diagnosticoDe($c, $c->publicacion)['visible'] ? 'Publicado' : 'Privado',
            ucfirst((string) $c->estado),
        ])->all());

        $activos = $cursos->where('estado', 'activo')->count();
        $publicados = $cursos->filter(fn (Curso $c): bool => CatalogoPublicoCursos::diagnosticoDe($c, $c->publicacion)['visible'])->count();

        return ExportacionPdfListado::responder(
            'cursos',
            'Catálogo Administrativo de Cursos',
            'Cursos registrados en el panel académico',
            ['Código', 'Nombre', 'Categoría', 'Modalidad', 'Duración', 'Precio', 'Publicación', 'Estado'],
            $filas,
            ['center', 'left', 'center', 'center', 'center', 'right', 'center', 'center'],
            'cursos_pdf_exportados',
            Curso::class,
            null,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'eliminados' => $filtros['eliminados'], 'con_busqueda' => $filtros['busqueda'] !== ''],
            kpis: [
                'Total cursos' => (string) $totalReal,
                'Activos (en vista)' => (string) $activos,
                'Publicados web' => (string) $publicados,
            ],
            indiceEstado: 7,
            totalReal: $totalReal,
        );
    }

    public function estudiantesExcel(Request $request, int $curso): BinaryFileResponse
    {
        $modelo = Curso::withTrashed()->findOrFail($curso);
        $mostrarMontos = $request->user()?->can('pagos.ver') === true;
        $relaciones = ['estudiante:id,dni,nombres,apellidos,telefono,email', 'convocatoria:id,codigo'];
        if ($mostrarMontos) {
            $relaciones['obligacionPago.transacciones'] = static fn ($q) => $q->where('estado', 'confirmada')->select(['id', 'obligacion_pago_id', 'tipo', 'monto']);
        }
        $matriculas = Matricula::query()
            ->where('curso_id', $modelo->id)
            ->where('estado', '!=', 'anulada')
            ->with($relaciones)
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id')
            ->limit(ExportacionListado::MAX_FILAS + 1)
            ->get();

        $filas = $matriculas->map(fn (Matricula $m): array => [
            $m->estudiante->dni ?? '—',
            $m->estudiante !== null ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
            $m->convocatoria->codigo ?? '—',
            $m->estudiante->telefono ?? '—',
            $m->estudiante->email ?? '—',
            $m->fecha_matricula->format('d/m/Y'),
            ucfirst((string) $m->estado),
            $mostrarMontos ? (float) GestionPagos::formato(self::pagadoConfirmadoCentimos($m)) : '—',
        ]);

        return ExportacionListado::responder(
            'curso-'.strtolower($modelo->codigo).'-estudiantes',
            'Estudiantes '.$modelo->codigo,
            'xlsx',
            ['DNI', 'Estudiante', 'Convocatoria', 'Teléfono', 'Correo', 'Fecha', 'Estado', 'Monto pagado'],
            $filas,
            'curso_estudiantes_exportados',
            Curso::class,
            AuditoriaAcademica::actorDe($request),
            ['curso_id' => $modelo->id, 'codigo' => $modelo->codigo],
        );
    }

    public function estudiantesPdf(Request $request, int $curso): Response
    {
        $modelo = Curso::withTrashed()->findOrFail($curso);
        $mostrarMontos = $request->user()?->can('pagos.ver') === true;
        $relaciones = ['estudiante:id,dni,nombres,apellidos,telefono', 'convocatoria:id,codigo'];
        if ($mostrarMontos) {
            $relaciones['obligacionPago.transacciones'] = static fn ($q) => $q->where('estado', 'confirmada')->select(['id', 'obligacion_pago_id', 'tipo', 'monto']);
        }
        $consulta = Matricula::query()
            ->where('curso_id', $modelo->id)
            ->where('estado', '!=', 'anulada')
            ->with($relaciones)
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id');

        $totalReal = (clone $consulta)->count();
        $matriculas = $consulta->limit(ExportacionPdfListado::MAX_FILAS)->get();
        $totalCentimos = 0;

        $filas = array_values($matriculas->map(function (Matricula $m) use ($mostrarMontos, &$totalCentimos): array {
            $pagado = $mostrarMontos ? self::pagadoConfirmadoCentimos($m) : 0;
            $totalCentimos += $pagado;

            return [
                $m->estudiante->dni ?? '—',
                $m->estudiante !== null ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
                $m->convocatoria->codigo ?? '—',
                $m->estudiante->telefono ?? '—',
                $m->fecha_matricula->format('d/m/Y'),
                ucfirst((string) $m->estado),
                $mostrarMontos ? ConfiguracionSistema::monto(GestionPagos::formato($pagado)) : '—',
            ];
        })->all());

        $totalTexto = ConfiguracionSistema::monto(GestionPagos::formato($totalCentimos));

        return ExportacionPdfListado::responder(
            'curso-'.strtolower($modelo->codigo).'-estudiantes',
            'Estudiantes del Curso: '.$modelo->nombre,
            $modelo->codigo.' · '.ucfirst((string) $modelo->modalidad).' · '.$modelo->duracion_horas.' horas',
            ['DNI', 'Estudiante', 'Convocatoria', 'Teléfono', 'Fecha', 'Estado', 'Monto pagado'],
            $filas,
            ['center', 'left', 'center', 'center', 'center', 'center', 'right'],
            'curso_estudiantes_pdf_exportados',
            Curso::class,
            $modelo->id,
            AuditoriaAcademica::actorDe($request),
            ['curso_id' => $modelo->id, 'codigo' => $modelo->codigo],
            kpis: [
                'Código' => $modelo->codigo,
                'Precio lista' => ConfiguracionSistema::monto($modelo->precio),
                'Matriculados activos' => (string) $totalReal,
                ...($mostrarMontos ? ['Total recaudado' => $totalTexto] : []),
            ],
            metadatos: ['Estado curso' => ucfirst((string) $modelo->estado)],
            indiceEstado: 5,
            filaTotales: ['TOTAL GENERAL ('.count($filas).' registros)', '', '', '', '', '', $mostrarMontos ? $totalTexto : '—'],
            totalReal: $totalReal,
            textoVacio: 'Este curso todavía no tiene estudiantes matriculados.',
        );
    }

    private static function pagadoConfirmadoCentimos(Matricula $matricula): int
    {
        $obligacion = $matricula->obligacionPago;
        if ($obligacion === null) {
            return 0;
        }
        $suma = 0;
        /** @var TransaccionPago $t */
        foreach ($obligacion->transacciones as $t) {
            $monto = GestionPagos::leer($t->monto);
            $suma += $t->tipo === 'pago' ? $monto : -$monto;
        }

        return max(0, $suma);
    }

    /** @return array{0: Builder<Curso>, 1: array<string, mixed>, 2: string} */
    private function consultaFiltrada(Request $request): array
    {
        $query = Curso::query()->with(self::FICHA)->conOfertaDeConvocatorias();

        $eliminados = $request->boolean('eliminados');
        if ($eliminados) {
            $query->onlyTrashed();
        }

        $publicado = ListFilter::in($request, 'publicado', ['1', '0']);
        $conCupos = $request->boolean('con_cupos');

        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda'),
            'categoria' => ListFilter::in($request, 'categoria', self::CATEGORIAS),
            'estado' => ListFilter::in($request, 'estado', self::ESTADOS),
            'modalidad' => ListFilter::in($request, 'modalidad', self::MODALIDADES),
            'con_cupos' => $conCupos,
            'publicado' => $publicado,
            'eliminados' => $eliminados,
        ];

        BusquedaLike::contiene($query, ['codigo', 'nombre'], $filtros['busqueda']);
        foreach (['categoria', 'estado', 'modalidad'] as $campo) {
            if ($filtros[$campo] !== '') {
                $query->where($campo, $filtros[$campo]);
            }
        }
        if ($conCupos) {
            // «Con cupos» = con al menos una convocatoria abierta o en curso con cupo libre.
            $query->conConvocatoriaMatriculable();
        }
        if ($publicado !== '') {
            // «Publicado» = la web lo muestra hoy (mismas condiciones que CatalogoPublicoCursos::diagnostico).
            $visible = function (Builder $q): void {
                if (! config('catalogo-publico.enabled', false)) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $hoy = now('America/Lima')->toDateString();
                $q->where('cursos.estado', 'activo')->whereNull('cursos.deleted_at')
                    ->whereHas('publicacion', fn ($f) => $f->where('publicada', true)
                        ->whereDate('vigente_desde', '<=', $hoy)->whereDate('vigente_hasta', '>=', $hoy)
                        ->whereNotNull('autorizado_at')->where('autorizado_at', '<=', now())
                        ->whereIn('autorizado_por', CatalogoPublicoCursos::autoresVigentes()));
            };
            $publicado === '1' ? $query->where($visible) : $query->whereNot($visible);
        }

        $orden = Listado::ordenar($query, $request, self::ORDENABLES, 'nombre');

        return [$query, $filtros, $orden];
    }

    public function store(StoreCursoRequest $request): JsonResponse
    {
        $curso = $this->gestion->crear($request->validated(), AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'El curso se registró correctamente.',
            'data' => $this->detalle($curso->refresh()),
        ], 201);
    }

    public function update(UpdateCursoRequest $request, Curso $curso): JsonResponse
    {
        $actualizado = $this->gestion->actualizar($curso, $request->validated(), AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'Los datos del curso se actualizaron correctamente.',
            'data' => $this->detalle($actualizado->refresh()),
        ]);
    }

    public function destroy(Request $request, Curso $curso): JsonResponse
    {
        $vigentes = $this->gestion->archivar($curso, AuditoriaAcademica::actorDe($request));

        if ($vigentes > 0) {
            abort(409, GestionCursos::mensajeMatriculasVigentes($vigentes));
        }

        return response()->json(['message' => 'El curso se eliminó correctamente.']);
    }

    public function restaurar(Request $request, int $curso): JsonResponse
    {
        $restaurado = $this->gestion->restaurar($curso, AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'El curso se restauró correctamente.',
            'data' => self::resumen($restaurado),
        ]);
    }

    public function show(int $curso): JsonResponse
    {
        return response()->json(['data' => $this->detalle(Curso::withTrashed()->findOrFail($curso))]);
    }

    /** @return array<string, mixed> */
    private function detalle(Curso $modelo): array
    {
        $modelo->loadMissing(self::FICHA);
        $totalEstudiantes = $modelo->estudiantes()->count();
        $estudiantes = $modelo->estudiantes()
            ->orderBy('apellidos')
            ->orderBy('nombres')
            ->limit(self::MAX_ESTUDIANTES_EN_FICHA)
            ->get(['estudiantes.id', 'estudiantes.nombres', 'estudiantes.apellidos']);

        return [
            ...self::resumen($modelo),
            'descripcion' => $modelo->descripcion,
            'duracion_horas' => $modelo->duracion_horas,
            'precio' => $modelo->precio,
            'horario' => $modelo->horario,
            'enlace_grupo_whatsapp' => Curso::enlaceGrupoVisible($modelo->enlace_grupo_whatsapp),
            'actualizado_en' => $modelo->updated_at?->toIso8601String(),
            'matriculas_activas' => $totalEstudiantes,
            // Minimizado: nombre y estado de la matrícula; sin documento, contacto, montos ni observaciones.
            'estudiantes' => $estudiantes->map(fn (Estudiante $estudiante): array => [
                'id' => $estudiante->id,
                'matricula_id' => self::pivote($estudiante, 'id'),
                'nombre' => trim($estudiante->nombres.' '.$estudiante->apellidos),
                'estado_matricula' => self::pivote($estudiante, 'estado'),
                'fecha_matricula' => substr(Entrada::texto(self::pivote($estudiante, 'fecha_matricula')), 0, 10) ?: null,
            ])->all(),
            'historial' => HistorialAuditoria::de(Curso::class, $modelo->id, self::ACCIONES_HISTORIAL),
        ];
    }

    /** Campo de la matrícula (tabla intermedia) cargada con la relación `estudiantes` del curso. */
    private static function pivote(Estudiante $estudiante, string $campo): mixed
    {
        $pivote = $estudiante->relationLoaded('pivot') ? $estudiante->getRelation('pivot') : null;

        return $pivote instanceof Model ? $pivote->getAttribute($campo) : null;
    }

    /** Carga la oferta de convocatorias si la consulta no la trajo ya (ficha, restauración). */
    private static function conOferta(Curso $curso): Curso
    {
        if (! array_key_exists('convocatorias_abiertas', $curso->getAttributes())) {
            $curso->cargarOfertaDeConvocatorias();
        }

        return $curso;
    }

    /** @return array<string, mixed> */
    private static function resumen(Curso $curso): array
    {
        $curso->loadMissing(self::FICHA);
        $visibilidad = CatalogoPublicoCursos::diagnosticoDe($curso, $curso->publicacion);

        return [
            'id' => $curso->id,
            'codigo' => $curso->codigo,
            'nombre' => $curso->nombre,
            'categoria' => $curso->categoria,
            'duracion_horas' => $curso->duracion_horas,
            'precio' => $curso->precio,
            'modalidad' => $curso->modalidad,
            'estado' => $curso->estado,
            'publicado' => $curso->relationLoaded('publicacion') && (bool) ($curso->publicacion->publicada ?? false),
            // Lo que ve hoy el público: «publicado» solo dice que la ficha está autorizada.
            'visible_en_web' => $visibilidad['visible'],
            'motivo_oculta' => $visibilidad['motivo'],
            'enlace_grupo_whatsapp' => Curso::enlaceGrupoVisible($curso->enlace_grupo_whatsapp),
            // Los cupos viven en las convocatorias (05/12/2026): el curso informa cuántas tiene abiertas y sus cupos libres.
            'convocatorias_abiertas' => Entrada::entero(self::conOferta($curso)->getAttribute('convocatorias_abiertas') ?? 0),
            'cupos_libres' => Entrada::entero($curso->getAttribute('cupos_libres') ?? 0),
            'eliminado' => $curso->trashed(),
            'creado_en' => $curso->created_at?->toIso8601String(),
        ];
    }
}
