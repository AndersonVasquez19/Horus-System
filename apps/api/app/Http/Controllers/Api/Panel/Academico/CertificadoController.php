<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Enums\EstadoCertificado;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Matricula;
use App\Models\User;
use App\Services\CorreoCertificados;
use App\Services\GestionCertificados;
use App\Support\AuditoriaAcademica;
use App\Support\BusquedaLike;
use App\Support\ConfiguracionSistema;
use App\Support\Entrada;
use App\Support\HoraLocal;
use App\Support\ListFilter;
use App\Support\Panel\ExportacionListado;
use App\Support\Panel\ExportacionPdfListado;
use App\Support\Panel\Listado;
use App\Support\UrlWeb;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Certificados académicos (`certificados.ver|emitir|anular`).
 * Emisión individual o por lote, descarga de diploma PDF horizontal y anulación auditada.
 */
final class CertificadoController extends Controller implements HasMiddleware
{
    private const ORDENABLES = [
        'emitido_en' => 'emitido_en',
        'codigo' => 'codigo',
        'estado' => 'estado',
    ];

    public function __construct(private readonly GestionCertificados $gestion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:certificados.ver', only: ['index', 'show', 'pdf', 'exportar', 'exportarPdf']),
            new Middleware('permission:certificados.ver|certificados.emitir', only: ['elegibilidad']),
            new Middleware('permission:certificados.emitir', only: ['emitir', 'emitirLote', 'enviarCorreo']),
            new Middleware('permission:certificados.anular', only: ['anular', 'destroy']),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        [$consulta, $filtros] = $this->consultaFiltrada($request);
        $orden = Listado::ordenar($consulta, $request, self::ORDENABLES, '-emitido_en');

        $contenido = Listado::contenido(Listado::responder(
            Listado::paginar($consulta, $request),
            fn (Certificado $c): array => $this->representar($c),
            $orden,
            $filtros,
        ));
        // Opciones del filtro de curso: solo los cursos que ya tienen certificados (acotado).
        $contenido['meta']['cursos'] = Curso::withTrashed()
            ->whereIn('id', Certificado::query()->select('curso_id')->distinct())
            ->orderBy('nombre')
            ->limit(200)
            ->get(['id', 'codigo', 'nombre'])
            ->map(fn (Curso $c): array => ['id' => $c->id, 'codigo' => $c->codigo, 'nombre' => $c->nombre])
            ->all();

        return response()->json($contenido)->header('Cache-Control', 'no-store, private');
    }

    public function exportar(Request $request): BinaryFileResponse
    {
        [$consulta, $filtros] = $this->consultaFiltrada($request);
        Listado::ordenar($consulta, $request, self::ORDENABLES, '-emitido_en');

        $filas = $consulta->limit(ExportacionListado::MAX_FILAS + 1)->get()->map(fn (Certificado $c): array => [
            $c->codigo,
            $c->estudiante->dni ?? '—',
            $c->estudiante !== null ? trim($c->estudiante->apellidos.', '.$c->estudiante->nombres) : '—',
            $c->curso->nombre ?? '—',
            $c->convocatoria->codigo ?? '—',
            $c->estado->etiqueta(),
            $c->emitido_en->timezone('America/Lima')->format('d/m/Y'),
            $c->correo_enviado_at !== null ? 'Sí' : 'No',
        ]);

        return ExportacionListado::responder(
            'certificados',
            'Certificados',
            'xlsx',
            ['Código', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Estado', 'Emitido', 'Enviado correo'],
            $filas,
            'certificados_exportados',
            Certificado::class,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'con_busqueda' => $filtros['busqueda'] !== ''],
        );
    }

    public function exportarPdf(Request $request): Response
    {
        [$consulta, $filtros] = $this->consultaFiltrada($request);
        Listado::ordenar($consulta, $request, self::ORDENABLES, '-emitido_en');

        $totalReal = (clone $consulta)->count();
        $items = $consulta->limit(ExportacionPdfListado::MAX_FILAS)->get();

        $filas = array_values($items->map(fn (Certificado $c): array => [
            $c->codigo,
            $c->estudiante->dni ?? '—',
            $c->estudiante !== null ? trim($c->estudiante->apellidos.', '.$c->estudiante->nombres) : '—',
            $c->curso->nombre ?? '—',
            $c->convocatoria->codigo ?? '—',
            $c->emitido_en->timezone('America/Lima')->format('d/m/Y'),
            $c->estado->etiqueta(),
        ])->all());

        $emitidos = $items->filter(fn (Certificado $c): bool => $c->estado === EstadoCertificado::Emitido)->count();
        $anulados = $items->filter(fn (Certificado $c): bool => $c->estado === EstadoCertificado::Anulado)->count();

        return ExportacionPdfListado::responder(
            'certificados',
            'Registro Oficial de Certificados',
            'Diplomas institucionales emitidos y anulados',
            ['Código', 'DNI', 'Estudiante', 'Curso', 'Convocatoria', 'Emitido', 'Estado'],
            $filas,
            ['center', 'center', 'left', 'left', 'center', 'center', 'center'],
            'certificados_pdf_exportados',
            Certificado::class,
            null,
            AuditoriaAcademica::actorDe($request),
            ['estado' => $filtros['estado'] ?: null, 'con_busqueda' => $filtros['busqueda'] !== ''],
            kpis: [
                'Total certificados' => (string) $totalReal,
                'Emitidos (en vista)' => (string) $emitidos,
                'Anulados (en vista)' => (string) $anulados,
            ],
            indiceEstado: 6,
            totalReal: $totalReal,
        );
    }

    /** @return array{0: Builder<Certificado>, 1: array{busqueda: string, estado: string, convocatoria: string, curso_id: int|null, estudiante_id: int|null, desde: string, hasta: string}} */
    private function consultaFiltrada(Request $request): array
    {
        $filtros = [
            'busqueda' => ListFilter::text($request, 'busqueda', 80),
            'estado' => ListFilter::in($request, 'estado', Certificado::ESTADOS),
            'convocatoria' => ListFilter::text($request, 'convocatoria', 40),
            'curso_id' => $this->idFiltro($request, 'curso_id'),
            'estudiante_id' => $this->idFiltro($request, 'estudiante_id'),
            'desde' => ListFilter::date($request, 'desde'),
            'hasta' => ListFilter::date($request, 'hasta'),
        ];

        $consulta = Certificado::query()->with(['estudiante', 'curso', 'convocatoria', 'emisor', 'anulador']);

        if ($filtros['curso_id'] !== null) {
            $consulta->where('curso_id', $filtros['curso_id']);
        }
        if ($filtros['estudiante_id'] !== null) {
            $consulta->where('estudiante_id', $filtros['estudiante_id']);
        }
        // Las fechas del filtro son días completos en Lima; `emitido_en` se guarda en UTC.
        if ($filtros['desde'] !== '') {
            $consulta->where('emitido_en', '>=', CarbonImmutable::parse($filtros['desde'], HoraLocal::ZONA)->startOfDay()->utc());
        }
        if ($filtros['hasta'] !== '') {
            $consulta->where('emitido_en', '<', CarbonImmutable::parse($filtros['hasta'], HoraLocal::ZONA)->addDay()->startOfDay()->utc());
        }

        if ($filtros['estado'] !== '') {
            $consulta->where('estado', $filtros['estado']);
        }

        if ($filtros['convocatoria'] !== '') {
            $identificador = strtolower($filtros['convocatoria']);
            $consulta->whereHas('convocatoria', fn (Builder $q): Builder => $q->where('identificador', $identificador)->orWhere('codigo', $filtros['convocatoria']));
        }

        if ($filtros['busqueda'] !== '') {
            $texto = $filtros['busqueda'];
            $consulta->where(function (Builder $q) use ($texto): void {
                BusquedaLike::contiene($q, ['codigo'], $texto);
                $q->orWhereHas('estudiante', function (Builder $est) use ($texto): void {
                    BusquedaLike::contiene($est, ['dni', 'nombres', 'apellidos'], $texto);
                })->orWhereHas('curso', function (Builder $curso) use ($texto): void {
                    BusquedaLike::contiene($curso, ['codigo', 'nombre'], $texto);
                });
            });
        }

        return [$consulta, $filtros];
    }

    private function idFiltro(Request $request, string $clave): ?int
    {
        $valor = Entrada::texto($request->input($clave));

        return ctype_digit($valor) && strlen($valor) <= 18 && (int) $valor > 0 ? (int) $valor : null;
    }

    /** Vista previa de los requisitos para emitir (bloqueos por edición, cobro, deuda o acta) sin emitir. */
    public function elegibilidad(Request $request, int $matricula): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        return response()->json(['data' => $this->gestion->vistaPrevia(Matricula::query()->findOrFail($matricula), $actor)])
            ->header('Cache-Control', 'no-store, private');
    }

    public function emitir(Request $request, int $matricula): JsonResponse
    {
        $datos = $request->validate([
            'motivo_excepcion' => ['nullable', 'string', 'min:5', 'max:300', 'not_regex:/[<>]/u'],
        ], [
            'motivo_excepcion.min' => 'El motivo de excepción debe tener al menos 5 caracteres.',
            'motivo_excepcion.max' => 'El motivo de excepción admite hasta 300 caracteres.',
            'motivo_excepcion.not_regex' => 'El motivo no puede contener etiquetas HTML.',
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $modeloMatricula = Matricula::query()->findOrFail($matricula);
        $certificado = $this->gestion->emitirParaMatricula(
            $modeloMatricula,
            $actor,
            isset($datos['motivo_excepcion']) ? (string) $datos['motivo_excepcion'] : null,
        );

        return response()->json([
            'message' => "Certificado {$certificado->codigo} emitido correctamente.",
            'data' => $this->representar($certificado),
        ], 201)->header('Cache-Control', 'no-store, private');
    }

    public function emitirLote(Request $request, string $identificador): JsonResponse
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);
        $convocatoria = Convocatoria::query()->where('identificador', strtolower($identificador))->firstOrFail();

        /** @var User $actor */
        $actor = $request->user();
        $resumen = $this->gestion->emitirLoteEdicion($convocatoria, $actor);

        $mensaje = $resumen['emitidos'] > 0
            ? "Se emitieron {$resumen['emitidos']} certificado(s) nuevos."
            : 'No hubo certificados nuevos por emitir en esta convocatoria.';

        return response()->json([
            'message' => $mensaje,
            'data' => $resumen,
        ])->header('Cache-Control', 'no-store, private');
    }

    public function destroy(Request $request, string $certificado): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $modelo = $this->buscar($certificado);
        $this->gestion->eliminar($modelo, $actor);

        return response()->json(['message' => "El certificado {$modelo->codigo} se eliminó."])
            ->header('Cache-Control', 'no-store, private');
    }

    public function anular(Request $request, string $certificado): JsonResponse
    {
        $datos = $request->validate([
            'motivo' => ['nullable', 'string', 'min:5', 'max:300', 'not_regex:/[<>]/u'],
        ], [
            'motivo.min' => 'El motivo debe tener al menos 5 caracteres.',
            'motivo.max' => 'El motivo admite hasta 300 caracteres.',
            'motivo.not_regex' => 'El motivo no puede contener etiquetas HTML.',
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $modelo = $this->buscar($certificado);
        $anulado = $this->gestion->anular($modelo, $actor, (string) ($datos['motivo'] ?? ''));

        return response()->json([
            'message' => "El certificado {$anulado->codigo} se anuló.",
            'data' => $this->representar($anulado),
        ])->header('Cache-Control', 'no-store, private');
    }

    public function enviarCorreo(Request $request, string $certificado): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        app(CorreoCertificados::class)->solicitar($actor, $this->buscar($certificado));

        return response()->json(['message' => 'El certificado se enviará por correo en unos minutos.'], 202)->header('Cache-Control', 'no-store, private');
    }

    public function pdf(Request $request, string $certificado): Response
    {
        $modelo = $this->buscar($certificado);

        // El QR apunta a la página pública de verificación; sin `HORUS_WEB_URL` válida conserva el texto anterior.
        $urlVerificacion = UrlWeb::ruta('/verificar/'.$modelo->codigo);
        $qrPayload = str_starts_with($urlVerificacion, 'http') ? $urlVerificacion : sprintf('HORUS-CERT|%s|%s', $modelo->codigo, $modelo->estado->value);
        $qrDataUri = (new \chillerlan\QRCode\QRCode)->render($qrPayload);

        AuditLog::record(
            'certificado_pdf_descargado',
            Certificado::class,
            $modelo->id,
            ['codigo' => $modelo->codigo],
            AuditoriaAcademica::actorDe($request),
        );

        $pdf = Pdf::loadView('pdf.certificado', [
            'certificado' => $modelo,
            'empresa' => ConfiguracionSistema::nombreEmpresa(),
            'qrDataUri' => $qrDataUri,
            'fechaGeneracion' => HoraLocal::ahora()->format('d/m/Y H:i'),
        ])->setPaper('a4', 'landscape');

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"certificado-{$modelo->codigo}.pdf\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    private function buscar(string $identificador): Certificado
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);

        return Certificado::query()
            ->with(['estudiante', 'curso', 'convocatoria', 'emisor', 'anulador'])
            ->where('identificador', strtolower($identificador))
            ->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function representar(Certificado $c): array
    {
        return [
            'identificador' => $c->identificador,
            'codigo' => $c->codigo,
            'estado' => $c->estado->value,
            'estado_etiqueta' => $c->estado->etiqueta(),
            'matricula_id' => $c->matricula_id,
            'estudiante' => [
                'id' => $c->estudiante?->id,
                'dni' => $c->estudiante->dni ?? '',
                'nombre' => $c->estudiante ? trim($c->estudiante->nombres.' '.$c->estudiante->apellidos) : 'No registrado',
            ],
            'curso' => [
                'id' => $c->curso?->id,
                'codigo' => $c->curso->codigo ?? '',
                'nombre' => $c->curso->nombre ?? '',
                'duracion_horas' => $c->curso?->duracion_horas,
            ],
            'edicion' => $c->convocatoria ? [
                'identificador' => $c->convocatoria->identificador,
                'codigo' => $c->convocatoria->codigo,
                'nombre' => $c->convocatoria->nombre,
            ] : null,
            'porcentaje_asistencia' => $c->porcentaje_asistencia !== null ? (float) $c->porcentaje_asistencia : null,
            'nota_final' => $c->nota_final !== null ? (float) $c->nota_final : null,
            'emitido_en' => $c->emitido_en->copy()->timezone(HoraLocal::ZONA)->toIso8601String(),
            'emitido_por' => $c->emisor?->name,
            'motivo_excepcion' => $c->motivo_excepcion,
            'anulado_en' => $c->anulado_en?->copy()->timezone(HoraLocal::ZONA)->toIso8601String(),
            'anulado_por' => $c->anulador?->name,
            'motivo_anulacion' => $c->motivo_anulacion,
            'correo_enviado_en' => $c->correo_enviado_at?->copy()->timezone(HoraLocal::ZONA)->toIso8601String(),
            'correo_error' => $c->correo_error,
        ];
    }
}
