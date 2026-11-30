<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCursoRequest;
use App\Http\Requests\UpdateCursoRequest;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Services\GestionCursos;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\ConfiguracionSistema;
use App\Support\Entrada;
use App\Support\HoraLocal;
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
use Symfony\Component\HttpFoundation\StreamedResponse;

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
    private const ACCIONES_HISTORIAL = [
        'curso_creado',
        'curso_actualizado',
        'curso_archivado',
        'curso_restaurado',
        'curso_publicado',
        'curso_despublicado',
        'curso_publicacion_imagen_actualizada',
        'curso_publicacion_imagen_eliminada',
    ];

    private const ORDENABLES = [
        'nombre' => 'nombre',
        'codigo' => 'codigo',
        'precio' => 'precio',
        'duracion' => 'duracion_horas',
        'cupos_disponibles' => 'cupos_disponibles',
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
            new Middleware('permission:cursos.crear', only: ['store', 'duplicar']),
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

    public function exportar(Request $request): StreamedResponse|BinaryFileResponse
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
            $c->cupos_disponibles,
            $c->cupos_maximos,
            $c->publicacion?->publicada === true ? 'Sí' : 'No',
            ucfirst((string) $c->estado),
        ]);

        return ExportacionListado::responder(
            'cursos',
            'Cursos',
            ExportacionListado::formato($request),
            ['ID', 'Código', 'Nombre', 'Categoría', 'Modalidad', 'Duración (h)', 'Precio (PEN)', 'Cupos disponibles', 'Cupos máximos', 'Publicado', 'Estado'],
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

        $filas = $cursos->map(fn (Curso $c): array => [
            $c->codigo,
            $c->nombre,
            ucfirst((string) $c->categoria),
            ucfirst((string) $c->modalidad),
            $c->duracion_horas.' h',
            ConfiguracionSistema::monto($c->precio),
            ($c->cupos_maximos - $c->cupos_disponibles).' / '.$c->cupos_maximos,
            ucfirst((string) $c->estado),
        ])->all();

        $activos = $cursos->where('estado', 'activo')->count();
        $publicados = $cursos->filter(fn (Curso $c): bool => $c->publicacion?->publicada === true)->count();

        return ExportacionPdfListado::responder(
            'cursos',
            'Catálogo Administrativo de Cursos',
            'Cursos registrados en el panel académico',
            ['Código', 'Nombre', 'Categoría', 'Modalidad', 'Duración', 'Precio', 'Cupos', 'Estado'],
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
        $matriculas = Matricula::query()
            ->where('curso_id', $modelo->id)
            ->with(['estudiante:id,dni,nombres,apellidos,telefono,email', 'convocatoria:id,codigo'])
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id')
            ->limit(ExportacionListado::MAX_FILAS + 1)
            ->get();
        $mostrarMontos = $request->user()?->can('pagos.ver') === true;

        $filas = $matriculas->map(fn (Matricula $m): array => [
            $m->estudiante?->dni ?? '—',
            $m->estudiante !== null ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
            $m->convocatoria?->codigo ?? '—',
            $m->estudiante?->telefono ?? '—',
            $m->estudiante?->email ?? '—',
            $m->fecha_matricula->format('d/m/Y'),
            ucfirst((string) $m->estado),
            $mostrarMontos ? Entrada::decimal($m->monto_pagado) : '—',
        ]);

        return ExportacionListado::responder(
            'curso-'.strtolower($modelo->codigo).'-estudiantes',
            'Estudiantes '.$modelo->codigo,
            'xlsx',
            ['DNI', 'Estudiante', 'Edición', 'Teléfono', 'Correo', 'Fecha', 'Estado', 'Monto pagado'],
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
        $consulta = Matricula::query()
            ->where('curso_id', $modelo->id)
            ->with(['estudiante:id,dni,nombres,apellidos,telefono', 'convocatoria:id,codigo'])
            ->orderByDesc('fecha_matricula')
            ->orderByDesc('id');

        $totalReal = (clone $consulta)->count();
        $matriculas = $consulta->limit(ExportacionPdfListado::MAX_FILAS)->get();
        $totalMonto = 0.0;
        $mostrarMontos = $request->user()?->can('pagos.ver') === true;

        $filas = $matriculas->map(function (Matricula $m) use ($mostrarMontos, &$totalMonto): array {
            $monto = $mostrarMontos ? Entrada::decimal($m->monto_pagado) : 0.0;
            $totalMonto += $monto;

            return [
                $m->estudiante?->dni ?? '—',
                $m->estudiante !== null ? trim($m->estudiante->apellidos.', '.$m->estudiante->nombres) : '—',
                $m->convocatoria?->codigo ?? '—',
                $m->estudiante?->telefono ?? '—',
                $m->fecha_matricula->format('d/m/Y'),
                ucfirst((string) $m->estado),
                $mostrarMontos && $m->monto_pagado !== null ? ConfiguracionSistema::monto($m->monto_pagado) : '—',
            ];
        })->all();

        $ocupados = max(0, $modelo->cupos_maximos - $modelo->cupos_disponibles);

        return ExportacionPdfListado::responder(
            'curso-'.strtolower($modelo->codigo).'-estudiantes',
            'Estudiantes del Curso: '.$modelo->nombre,
            $modelo->codigo.' · '.ucfirst((string) $modelo->modalidad).' · '.$modelo->duracion_horas.' horas',
            ['DNI', 'Estudiante', 'Edición', 'Teléfono', 'Fecha', 'Estado', 'Monto pagado'],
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
                'Cupos ocupados' => $ocupados.' / '.$modelo->cupos_maximos,
                ...($mostrarMontos ? ['Total recaudado' => ConfiguracionSistema::monto($totalMonto)] : []),
            ],
            metadatos: ['Estado curso' => ucfirst((string) $modelo->estado)],
            indiceEstado: 5,
            filaTotales: ['TOTAL GENERAL ('.count($filas).' registros)', '', '', '', '', '', $mostrarMontos ? ConfiguracionSistema::monto($totalMonto) : '—'],
            totalReal: $totalReal,
            textoVacio: 'Este curso todavía no tiene estudiantes matriculados.',
        );
    }

    /** @return array{0: Builder<Curso>, 1: array<string, mixed>, 2: string} */
    private function consultaFiltrada(Request $request): array
    {
        $hoy = HoraLocal::hoy();
        $query = Curso::query()
            ->with('publicacion:id,curso_id,publicada,titulo,vigente_hasta')
            ->withExists(['convocatorias as tiene_edicion_abierta' => fn ($q) => $q->whereIn('estado', Convocatoria::MATRICULABLES)->whereDate('fecha_fin', '>=', $hoy)]);

        $eliminados = $request->boolean('eliminados');
        if ($eliminados) {
            $query->onlyTrashed();
        }

        $publicado = ListFilter::in($request, 'publicado', ['1', '0']);
        $conCupos = $request->boolean('con_cupos');
        $fichaDesactualizada = $request->boolean('ficha_desactualizada');

        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda'),
            'categoria' => ListFilter::in($request, 'categoria', self::CATEGORIAS),
            'estado' => ListFilter::in($request, 'estado', self::ESTADOS),
            'modalidad' => ListFilter::in($request, 'modalidad', self::MODALIDADES),
            'con_cupos' => $conCupos,
            'publicado' => $publicado,
            'ficha_desactualizada' => $fichaDesactualizada,
            'eliminados' => $eliminados,
        ];

        BusquedaLike::contiene($query, ['codigo', 'nombre'], $filtros['busqueda']);
        foreach (['categoria', 'estado', 'modalidad'] as $campo) {
            if ($filtros[$campo] !== '') {
                $query->where($campo, $filtros[$campo]);
            }
        }
        if ($conCupos) {
            $query->where('cupos_disponibles', '>', 0);
        }
        if ($publicado === '1') {
            $query->whereHas('publicacion', fn ($q) => $q->where('publicada', true));
        } elseif ($publicado === '0') {
            $query->whereDoesntHave('publicacion', fn ($q) => $q->where('publicada', true));
        }

        if ($fichaDesactualizada) {
            // Mismo criterio que `ficha_desactualizada` del resumen: ficha publicada y visible cuyo título ya no es el
            // nombre del curso, o sin ninguna edición abierta. El detalle de la ficha lista todas las diferencias.
            $query->whereHas('publicacion', fn ($q) => $q->where('publicada', true)->whereDate('vigente_hasta', '>=', $hoy)
                ->where(fn ($d) => $d->whereColumn('curso_publicaciones.titulo', '<>', 'cursos.nombre')
                    ->orWhereNotExists(fn ($e) => $e->selectRaw('1')->from('convocatorias')
                        ->whereColumn('convocatorias.curso_id', 'cursos.id')
                        ->whereNull('convocatorias.deleted_at')
                        ->whereIn('convocatorias.estado', Convocatoria::MATRICULABLES)
                        ->whereDate('convocatorias.fecha_fin', '>=', $hoy))));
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

    public function duplicar(Request $request, Curso $curso): JsonResponse
    {
        $copia = $this->gestion->duplicar($curso, AuditoriaAcademica::actorDe($request));

        return response()->json([
            'message' => 'El curso se duplicó correctamente.',
            'data' => $this->detalle($copia->refresh()),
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

        return response()->json(['message' => 'El curso se archivó correctamente.']);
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
        // Las mismas columnas y el mismo dato de ediciones que usa el listado: `resumen` calcula con ellos «ficha desactualizada».
        $modelo->loadMissing('publicacion:id,curso_id,publicada,titulo,vigente_hasta');
        $modelo->loadExists(['convocatorias as tiene_edicion_abierta' => fn ($q) => $q->whereIn('estado', Convocatoria::MATRICULABLES)->whereDate('fecha_fin', '>=', HoraLocal::hoy())]);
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

    /** Aviso del listado: ficha publicada y visible cuyo título ya no es el nombre del curso, o sin ediciones abiertas. */
    private static function fichaDesactualizada(Curso $curso): bool
    {
        if (! $curso->relationLoaded('publicacion') || $curso->publicacion === null || ! $curso->publicacion->publicada) {
            return false;
        }
        $ficha = $curso->publicacion;
        if ($ficha->vigente_hasta->toDateString() < HoraLocal::hoy()) {
            return false;
        }
        $sinEdicion = array_key_exists('tiene_edicion_abierta', $curso->getAttributes()) && ! (bool) $curso->getAttribute('tiene_edicion_abierta');

        return $ficha->titulo !== $curso->nombre || $sinEdicion;
    }

    /** @return array<string, mixed> */
    private static function resumen(Curso $curso): array
    {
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
            'ficha_desactualizada' => self::fichaDesactualizada($curso),
            'enlace_grupo_whatsapp' => Curso::enlaceGrupoVisible($curso->enlace_grupo_whatsapp),
            'cupos_maximos' => $curso->cupos_maximos,
            'cupos_disponibles' => $curso->cupos_disponibles,
            'eliminado' => $curso->trashed(),
            'creado_en' => $curso->created_at?->toIso8601String(),
        ];
    }
}
