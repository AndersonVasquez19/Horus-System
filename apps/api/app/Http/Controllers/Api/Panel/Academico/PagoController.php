<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Enums\EstadoCertificado;
use App\Http\Controllers\Controller;
use App\Http\Requests\ReversarPagoRequest;
use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Models\MetodoPago;
use App\Models\ObligacionPago;
use App\Models\TransaccionPago;
use App\Models\User;
use App\Services\AprobacionReverso;
use App\Services\ComprobantesPago;
use App\Services\GestionPagos;
use App\Support\HoraLocal;
use App\Support\Panel\PrecondicionesPanel;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use RuntimeException;

/**
 * Finanzas (`pagos.ver|planificar|registrar|confirmar|reversar`). Toda escritura pasa por {@see GestionPagos}. Las respuestas
 * llevan los importes como texto decimal (PEN) y nunca incluyen la clave de idempotencia ni datos de quien opera.
 */
final class PagoController extends Controller implements HasMiddleware
{
    public function __construct(private readonly GestionPagos $gestion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            new Middleware('permission:pagos.ver', only: ['metodos', 'deMatricula', 'verComprobante', 'recibo']),
            new Middleware('permission:pagos.registrar', only: ['adjuntarComprobante', 'registrar', 'registrarDeMatricula', 'generarObligacion', 'verificarReferencia']),
            new Middleware('permission:pagos.planificar', only: ['crearObligacion', 'anular']),
            new Middleware('permission:pagos.confirmar', only: ['confirmar', 'rechazar']),
            new Middleware('permission:pagos.reversar', only: ['reversar', 'solicitarReverso']),
        ];
    }

    /** Verifica si un código de operación (Yape/banco) ya fue usado en otra transacción no rechazada ni reversada. */
    public function verificarReferencia(Request $request): JsonResponse
    {
        $referencia = trim(\App\Support\Entrada::texto($request->query('referencia', '')));
        if (mb_strlen($referencia) < 3) {
            return response()->json(['data' => ['duplicada' => false, 'coincidencias' => []]]);
        }

        $filas = TransaccionPago::query()
            ->where('tipo', 'pago')
            ->whereIn('estado', ['pendiente', 'confirmada'])
            ->whereRaw('LOWER(referencia) = ?', [mb_strtolower($referencia)])
            ->whereNotExists(function (\Illuminate\Database\Query\Builder $q): void {
                $q->from('transacciones_pago as rev')
                    ->whereColumn('rev.reversa_de_id', 'transacciones_pago.id')
                    ->where('rev.estado', 'confirmada');
            })
            ->with(['obligacion:id,identificador,matricula_id'])
            ->latest('id')
            ->limit(5)
            ->get();

        $coincidencias = [];
        foreach ($filas as $t) {
            if ($t->obligacion === null) {
                continue;
            }
            $coincidencias[] = [
                'obligacion' => $t->obligacion->identificador,
                'matricula_id' => $t->obligacion->matricula_id,
                'estado' => $t->estado,
                'fecha_pago' => substr(\App\Support\Entrada::texto($t->fecha_pago), 0, 10),
            ];
        }

        return response()->json([
            'data' => [
                'duplicada' => $coincidencias !== [],
                'coincidencias' => $coincidencias,
            ],
        ]);
    }

    public function metodos(): JsonResponse
    {
        return $this->json(['data' => MetodoPago::query()->where('activo', true)->orderBy('nombre')->get(['codigo', 'nombre'])->all()]);
    }

    /** Recibo e historial de pagos confirmados en PDF (sin claves ni enlaces privados). */
    public function recibo(Request $request, string $obligacion): Response
    {
        /** @var User|null $usuario */
        $usuario = $request->user();
        $modelo = $this->buscar($obligacion);
        $modelo->loadMissing(['matricula.estudiante', 'matricula.curso', 'matricula.convocatoria', 'cuotas', 'transacciones.metodo', 'transacciones.reversaDe']);
        $detalle = $this->detalle($modelo);

        AuditLog::record('pago_recibo_pdf', ObligacionPago::class, $modelo->id, ['matricula_id' => $modelo->matricula_id], $usuario?->id);

        $pdf = Pdf::loadView('pdf.recibo-pago', [
            'obligacion' => $modelo,
            'detalle' => $detalle,
            'fecha' => HoraLocal::ahora()->format('d/m/Y H:i'),
        ]);

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"recibo-pago-{$modelo->identificador}.pdf\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /** Obligación vigente de una matrícula (o `data: null` si todavía no tiene). */
    public function deMatricula(int $matricula): JsonResponse
    {
        $o = ObligacionPago::query()->where('matricula_id', $matricula)->where('estado', 'vigente')->first();
        abort_if($o === null && ! Matricula::query()->withTrashed()->whereKey($matricula)->exists(), 404);

        return $this->json(['data' => $o === null ? null : $this->detalle($this->buscar($o->identificador))]);
    }

    public function crearObligacion(Request $request, int $matricula): JsonResponse
    {
        $datos = $request->validate([
            'concepto' => ['required', 'string', 'min:3', 'max:120', 'not_regex:/[<>]/u'],
            'plan' => ['required', 'string', 'in:completo,fraccionado'],
            'monto_total' => ['required'],
            'cuotas' => ['nullable', 'array', 'max:'.GestionPagos::MAX_CUOTAS],
            'cuotas.*' => ['array:monto,vence'],
            'cuotas.*.monto' => ['required'],
            'cuotas.*.vence' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01', 'before_or_equal:2035-12-31'],
        ], [
            'concepto.required' => 'Indica el concepto.',
            'plan.in' => 'El plan debe ser completo o fraccionado.',
            'monto_total.required' => 'Indica el monto total.',
            'cuotas.*.vence.date_format' => 'La fecha de la cuota debe tener el formato AAAA-MM-DD.',
            'cuotas.*.vence.after_or_equal' => 'La fecha de la cuota no puede ser anterior a 2020.',
            'cuotas.*.vence.before_or_equal' => 'La fecha de la cuota no puede ser posterior a 2035.',
        ]);
        $o = $this->gestion->crearObligacion($request, $matricula, $datos);

        return $this->json(['message' => 'La obligación de pago se creó.', 'data' => $this->detalle($this->buscar($o->identificador))], 201);
    }

    public function anular(Request $request, string $obligacion): JsonResponse
    {
        $o = $this->gestion->anularObligacion($request, $this->buscar($obligacion)->identificador, $this->motivo($request));

        return $this->json(['message' => 'La obligación se anuló.', 'data' => $this->detalle($this->buscar($o->identificador))]);
    }

    public function registrar(Request $request, string $obligacion): JsonResponse
    {
        PrecondicionesPanel::aplicar($request);
        $datos = $request->validate([
            'metodo' => ['required', 'string', 'max:20'],
            'monto' => ['required'],
            'fecha_pago' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01'],
            'referencia' => ['nullable', 'string', 'max:80', new \App\Rules\TextoSeguro],
            'confirmar' => ['nullable', 'boolean'],
        ], [
            'metodo.required' => 'Selecciona el método de pago.',
            'monto.required' => 'Indica el importe.',
            'fecha_pago.date_format' => 'La fecha debe tener el formato AAAA-MM-DD.',
            'fecha_pago.after_or_equal' => 'La fecha de pago no puede ser anterior a 2020.',
        ]);
        [$t, $creada] = $this->gestion->registrarPago($request, $this->buscar($obligacion)->identificador, $datos, $request->header('Idempotency-Key'));

        return $this->json([
            'message' => $creada ? 'El pago se registró.' : 'Este pago ya estaba registrado.',
            'transaccion' => $t->identificador,
            'data' => $this->detalle($this->buscar($obligacion)),
        ], $creada ? 201 : 200);
    }

    /**
     * Registra un pago sobre una matrícula. Si aún no tiene obligación vigente, el servidor la crea (pago completo por el precio del
     * curso). La respuesta incluye el identificador del pago nuevo para adjuntarle la captura del comprobante.
     */
    public function registrarDeMatricula(Request $request, int $matricula): JsonResponse
    {
        PrecondicionesPanel::aplicar($request);
        $datos = $request->validate([
            'metodo' => ['required', 'string', 'max:20'],
            'monto' => ['required'],
            'fecha_pago' => ['required', 'date_format:Y-m-d', 'after_or_equal:2020-01-01'],
            'referencia' => ['nullable', 'string', 'max:80', new \App\Rules\TextoSeguro],
            'confirmar' => ['nullable', 'boolean'],
        ], [
            'metodo.required' => 'Selecciona el método de pago.',
            'monto.required' => 'Indica el importe.',
            'fecha_pago.date_format' => 'La fecha debe tener el formato AAAA-MM-DD.',
            'fecha_pago.after_or_equal' => 'La fecha de pago no puede ser anterior a 2020.',
        ]);
        [$t, $o, $creada] = $this->gestion->registrarPagoDeMatricula($request, $matricula, $datos, $request->header('Idempotency-Key'));

        return $this->json([
            'message' => $creada ? 'El pago se registró.' : 'Este pago ya estaba registrado.',
            'transaccion' => $t->identificador,
            'data' => $this->detalle($this->buscar($o->identificador)),
        ], $creada ? 201 : 200);
    }

    /** Regulariza en 1 clic una matrícula sin obligación vigente, generando su deuda por el precio del curso. */
    public function generarObligacion(Request $request, int $matricula): JsonResponse
    {
        [$o, $creada] = $this->gestion->generarObligacionAutomatica($request, $matricula);

        return $this->json([
            'message' => $creada ? 'Se generó la obligación de cobro.' : 'Esta matrícula ya tenía una obligación vigente.',
            'data' => $this->detalle($this->buscar($o->identificador)),
        ], $creada ? 201 : 200);
    }

    /** Adjunta la captura del comprobante (campo `imagen`, JPG/PNG/WebP de hasta 3 MB) a un pago por confirmar. */
    public function adjuntarComprobante(Request $request, string $transaccion): JsonResponse
    {
        $request->validate(['imagen' => ComprobantesPago::reglas(permitirPdf: true)], [
            'imagen.required' => 'Adjunta el comprobante de pago.',
            'imagen.mimes' => 'Sube una captura en JPG, PNG o WebP, o un PDF.',
            'imagen.mimetypes' => 'Sube una captura en JPG, PNG o WebP, o un PDF.',
            'imagen.max' => 'El comprobante no puede pasar de 3 MB.',
        ]);
        $t = $this->gestion->adjuntarComprobante($request, $transaccion, $request->file('imagen'));

        return $this->json([
            'message' => 'El comprobante se adjuntó.',
            // Solo avisa: la misma captura en otro pago vigente suele ser un error o un cobro duplicado; decide quien confirma.
            'advertencias' => ['imagen_repetida' => $this->gestion->imagenesRepetidas([$t->id])[$t->id] ?? null],
            'data' => $this->detalle($t->obligacion()->firstOrFail()),
        ]);
    }

    /** Sirve la captura con su tipo real; solo con permiso, sin caché y sin posibilidad de ejecutarse en el navegador. */
    public function verComprobante(Request $request, string $transaccion): Response
    {
        $c = $this->gestion->leerComprobante($request, $transaccion);
        // Una captura se muestra en línea; un PDF SOLO se descarga (nunca se abre en el navegador: puede traer contenido activo).
        $disposicion = $c['tipo'] === ComprobantesPago::PDF ? 'attachment; filename="comprobante-de-pago.pdf"' : 'inline';

        return response($c['bytes'], 200, [
            'Content-Type' => $c['tipo'], 'Content-Disposition' => $disposicion, 'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-store, private', 'Content-Security-Policy' => "default-src 'none'; img-src 'self' data:; sandbox",
        ]);
    }

    public function confirmar(Request $request, string $transaccion): JsonResponse
    {
        $t = $this->gestion->confirmar($request, $transaccion);

        return $this->json(['message' => 'El pago se confirmó.', 'data' => $this->detalle($t->obligacion()->firstOrFail())]);
    }

    public function rechazar(Request $request, string $transaccion): JsonResponse
    {
        $t = $this->gestion->rechazar($request, $transaccion, $this->motivo($request));

        return $this->json(['message' => 'El pago se rechazó.', 'data' => $this->detalle($t->obligacion()->firstOrFail())]);
    }

    public function reversar(ReversarPagoRequest $request, string $transaccion): JsonResponse
    {
        $t = $this->gestion->reversar($request, $transaccion, $this->motivo($request), $request->anularCertificado());

        return $this->json(['message' => 'El pago se anuló.', 'data' => $this->detalle($t->obligacion()->firstOrFail())]);
    }

    /** Solicita a Gerencia la aprobación del reverso de un pago desde el umbral configurado (motivo obligatorio). */
    public function solicitarReverso(Request $request, string $transaccion, AprobacionReverso $aprobacion): JsonResponse
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $transaccion) === 1, 404);
        $usuario = $request->user();
        abort_unless($usuario instanceof User, 401);
        $t = TransaccionPago::query()->where('identificador', strtolower($transaccion))->firstOrFail();
        $aprobacion->solicitar($usuario, $t, $this->motivo($request));

        return $this->json(['message' => 'Solicitud enviada a Gerencia. Cuando la aprueben podrás anular el pago.', 'data' => $this->detalle($t->obligacion()->firstOrFail())], 201);
    }

    /** `imagen`, `pdf` o `null` (sin comprobante). El navegador lo usa para elegir entre mostrar la captura o descargar el PDF. */
    private static function tipoComprobante(TransaccionPago $t): ?string
    {
        $c = $t->comprobante;

        return $c === null ? null : ($c->mime === ComprobantesPago::PDF ? 'pdf' : 'imagen');
    }

    private function motivo(Request $request): string
    {
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:10', 'max:200', 'not_regex:/[<>]/u']], [
            'motivo.required' => 'Indica el motivo.', 'motivo.min' => 'El motivo debe tener al menos 10 caracteres.', 'motivo.max' => 'El motivo admite hasta 200 caracteres.', 'motivo.not_regex' => 'El motivo no puede contener los caracteres < ni >.',
        ]);

        return trim($datos['motivo']);
    }

    private function buscar(string $identificador): ObligacionPago
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);

        return ObligacionPago::query()->with(['matricula.estudiante', 'matricula.convocatoria', 'cuotas', 'transacciones.metodo', 'transacciones.reversaDe', 'transacciones.comprobante'])
            ->where('identificador', strtolower($identificador))->firstOrFail();
    }

    /** @param  array{total: int, confirmado: int, pendiente: int, saldo: int}|null  $saldos */
    private function estadoCobro(ObligacionPago $o, ?array $saldos = null): string
    {
        if ($o->estado === 'anulada') {
            return 'anulada';
        }
        $s = $saldos ?? $this->gestion->saldos($o);

        return $s['confirmado'] <= 0 ? 'pendiente' : ($s['confirmado'] >= $s['total'] ? 'pagada' : 'parcial');
    }

    /** @return array<string, mixed> */
    private function resumen(ObligacionPago $o): array
    {
        $s = $this->gestion->saldos($o);
        $matricula = $o->matricula;
        if ($matricula === null) {
            throw new RuntimeException("La obligación {$o->identificador} no tiene matrícula asociada.");
        }
        $e = $matricula->estudiante;
        if ($e === null) {
            throw new RuntimeException("La matrícula {$matricula->id} no tiene estudiante asociado.");
        }
        $proximaCuota = null;
        if ($o->estado === 'vigente' && $s['total'] > $s['confirmado']) {
            $o->loadMissing('cuotas');
            $restante = $s['confirmado'];
            $hoy = HoraLocal::hoy();
            foreach ($o->cuotas->sortBy('numero') as $cuota) {
                $montoCuota = GestionPagos::leer($cuota->monto);
                $cubierto = min($montoCuota, $restante);
                $restante -= $cubierto;
                $saldoCuota = $montoCuota - $cubierto;
                if ($saldoCuota > 0) {
                    $vence = substr((string) $cuota->vence, 0, 10);
                    $proximaCuota = [
                        'numero' => $cuota->numero,
                        'vence' => $vence,
                        'saldo' => GestionPagos::formato($saldoCuota),
                        'vencida' => $vence < $hoy,
                    ];

                    break;
                }
            }
        }

        return [
            'identificador' => $o->identificador,
            'matricula_id' => $matricula->id,
            'estudiante' => [
                'id' => $e->id,
                'dni' => $e->dni,
                'nombre' => trim($e->apellidos.', '.$e->nombres),
                'telefono' => $e->telefono,
                'email' => $e->email,
            ],
            'edicion' => $matricula->convocatoria?->codigo,
            'concepto' => $o->concepto,
            'plan' => $o->plan,
            'estado' => $this->estadoCobro($o, $s),
            'moneda' => $o->moneda,
            'monto_total' => GestionPagos::formato($s['total']),
            'pagado' => GestionPagos::formato($s['confirmado']),
            'pendiente_confirmar' => GestionPagos::formato($s['pendiente']),
            'saldo' => GestionPagos::formato(max(0, $s['total'] - $s['confirmado'])),
            'proxima_cuota' => $proximaCuota,
        ];
    }

    /** @return array<string, mixed> */
    private function detalle(ObligacionPago $o): array
    {
        $o->loadMissing(['matricula.estudiante', 'matricula.convocatoria', 'cuotas', 'transacciones.metodo', 'transacciones.reversaDe']);
        $pagado = $this->gestion->pagadoPorCuota($o);
        $repetidas = $this->gestion->imagenesRepetidas(array_values($o->transacciones->where('tipo', 'pago')->map(fn (TransaccionPago $t): int => $t->id)->all()));
        $aprobacionesReverso = app(AprobacionReverso::class)->estados($o->transacciones);

        return [
            ...$this->resumen($o),
            'motivo_anulacion' => $o->motivo_anulacion,
            // Para avisar al anular un pago: código del certificado emitido de la matrícula, si lo hay.
            'certificado_vigente' => $this->certificadoVigente($o),
            'cuotas' => $o->cuotas->map(function ($c) use ($pagado): array {
                $monto = GestionPagos::leer($c->monto);
                $p = $pagado[$c->id] ?? 0;

                return ['numero' => $c->numero, 'monto' => GestionPagos::formato($monto), 'vence' => substr((string) $c->vence, 0, 10), 'pagado' => GestionPagos::formato($p), 'saldo' => GestionPagos::formato(max(0, $monto - $p))];
            })->values()->all(),
            'transacciones' => $o->transacciones->map(fn (TransaccionPago $t): array => [
                // Solo en pagos cuyo reverso exige aprobación (desde el umbral): `ninguna`, `pendiente`, `aprobado` o `rechazado`.
                'reverso_aprobacion' => $aprobacionesReverso[$t->identificador]['estado'] ?? null,
                'imagen_repetida' => $repetidas[$t->id] ?? null,
                'identificador' => $t->identificador,
                'tipo' => $t->tipo,
                'estado' => $t->estado,
                'monto' => GestionPagos::formato(GestionPagos::leer($t->monto)),
                'metodo' => $t->metodo->nombre ?? '',
                'metodo_codigo' => $t->metodo->codigo ?? '',
                'registrado_por_yo' => $t->registrado_por !== null && $t->registrado_por === auth()->id(),
                'fecha_pago' => substr((string) $t->fecha_pago, 0, 10),
                'referencia' => $t->referencia,
                'motivo' => $t->motivo,
                'reversa_de' => $t->reversaDe?->identificador,
                'tiene_comprobante' => $t->comprobante !== null,
                'tipo_comprobante' => self::tipoComprobante($t),
                'revertida' => $t->tipo === 'pago' && $o->transacciones->contains(fn (TransaccionPago $x): bool => $x->reversa_de_id === $t->id),
            ])->values()->all(),
        ];
    }

    private function certificadoVigente(ObligacionPago $o): ?string
    {
        $codigo = Certificado::query()->where('matricula_id', $o->matricula_id)->where('estado', EstadoCertificado::Emitido->value)->value('codigo');

        return is_string($codigo) ? $codigo : null;
    }

    /** @param array<string, mixed> $cuerpo */
    private function json(array $cuerpo, int $estado = 200): JsonResponse
    {
        return response()->json($cuerpo, $estado)->header('Cache-Control', 'no-store, private');
    }
}
