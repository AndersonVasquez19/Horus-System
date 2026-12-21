<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\EstadoCertificado;
use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Models\User;
use App\Support\CodigoSecuencial;
use App\Support\HoraLocal;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Emisión, anulación y verificación pública de certificados académicos.
 *
 * Reglas:
 *  - Una matrícula anulada o eliminada no puede recibir certificado.
 *  - A lo sumo un certificado en estado `emitido` por matrícula (se bloquea la matrícula con `lockForUpdate`).
 *  - Código secuencial único `HORUS-AAAA-NNNN` tomado de `secuencias_codigo` dentro de la misma transacción.
 *  - La elegibilidad (edición válida, cobro saldado y, si se configura, edición cerrada) sale de {@see ElegibilidadCertificado}: ante un
 *    bloqueo solo un administrador puede emitir indicando un `motivo_excepcion`.
 *  - La verificación pública jamás expone DNI, correo, teléfono ni nombre completo (solo iniciales abreviadas).
 */
class GestionCertificados
{
    public function __construct(private readonly ElegibilidadCertificado $elegibilidad) {}

    public function emitirParaMatricula(Matricula $matricula, User $actor, ?string $motivoExcepcion = null, int $demoraCorreo = 0): Certificado
    {
        $motivoLimpio = $motivoExcepcion !== null ? trim($motivoExcepcion) : '';
        $motivo = $motivoLimpio !== '' ? $motivoLimpio : null;

        $emitido = DB::transaction(function () use ($matricula, $actor, $motivo): Certificado {
            /** @var Matricula $bloqueada */
            $bloqueada = Matricula::query()
                ->with(['estudiante', 'curso', 'convocatoria', 'obligacionPago.transacciones'])
                ->lockForUpdate()
                ->findOrFail($matricula->id);

            abort_if($bloqueada->estado === 'anulada', 409, 'No se puede emitir un certificado para una matrícula anulada.');

            $vigente = Certificado::query()
                ->where('matricula_id', $bloqueada->id)
                ->where('estado', EstadoCertificado::Emitido->value)
                ->first();

            abort_if($vigente !== null, 409, "Esta matrícula ya cuenta con el certificado vigente {$vigente?->codigo}.");

            $errores = $this->elegibilidad->bloqueos($bloqueada);
            if ($errores !== []) {
                if ($motivo === null || ! $actor->hasRole('admin')) {
                    throw ValidationException::withMessages(['matricula' => implode(' ', array_column($errores, 'mensaje'))]);
                }
            }

            $codigo = CodigoSecuencial::siguiente('HORUS');

            $certificado = Certificado::query()->create([
                'identificador' => (string) Str::uuid(),
                'codigo' => $codigo,
                'matricula_id' => $bloqueada->id,
                'convocatoria_id' => $bloqueada->convocatoria_id,
                'estudiante_id' => $bloqueada->estudiante_id,
                'curso_id' => $bloqueada->curso_id,
                'estado' => EstadoCertificado::Emitido,
                'emitido_en' => now(), // UTC, como toda columna con hora (HoraLocal solo es para mostrar)
                'emitido_por' => $actor->id,
                'motivo_excepcion' => $errores !== [] ? $motivo : null,
            ]);

            AuditLog::record(
                'certificado_emitido',
                Certificado::class,
                $certificado->id,
                [
                    'codigo' => $certificado->codigo,
                    'matricula_id' => $bloqueada->id,
                    'convocatoria_id' => $bloqueada->convocatoria_id,
                    'con_excepcion' => $errores !== [],
                    'bloqueos' => array_column($errores, 'codigo'),
                ],
                $actor->id,
            );

            return $certificado->load(['estudiante', 'curso', 'convocatoria', 'emisor']);
        });

        // Fuera de la transacción: un fallo de la cola nunca deshace la emisión.
        app(CorreoCertificados::class)->encolarSiAutomatico($emitido, $demoraCorreo);

        return $emitido;
    }

    /**
     * Anula los certificados emitidos de una matrícula (matrícula anulada o eliminada, o pago anulado a pedido del personal).
     * Se llama dentro de la transacción del llamador; el correo de anulación se despacha `afterCommit`.
     *
     * @return int certificados anulados
     */
    public function anularVigentesDeMatricula(int $matriculaId, int $actor, string $motivo): int
    {
        $emitidos = Certificado::query()->where('matricula_id', $matriculaId)
            ->where('estado', EstadoCertificado::Emitido)->lockForUpdate()->get();

        foreach ($emitidos as $certificado) {
            $certificado->estado = EstadoCertificado::Anulado;
            $certificado->anulado_en = now();
            $certificado->anulado_por = $actor;
            $certificado->motivo_anulacion = $motivo;
            $certificado->save();

            AuditLog::record('certificado_anulado', Certificado::class, $certificado->id,
                ['codigo' => $certificado->codigo, 'matricula_id' => $matriculaId], $actor);

            app(CorreoCertificados::class)->encolarAnulacionSiAutomatico($certificado);
        }

        return $emitidos->count();
    }

    public function anular(Certificado $certificado, User $actor, string $motivo): Certificado
    {
        $motivoLimpio = trim($motivo);
        if ($motivoLimpio !== '' && mb_strlen($motivoLimpio) < 5) {
            throw ValidationException::withMessages(['motivo' => 'Indica un motivo de anulación de al menos 5 caracteres.']);
        }

        $anulado = DB::transaction(function () use ($certificado, $actor, $motivoLimpio): Certificado {
            /** @var Certificado $bloqueado */
            $bloqueado = Certificado::query()->lockForUpdate()->findOrFail($certificado->id);

            abort_if($bloqueado->estado === EstadoCertificado::Anulado, 409, 'Este certificado ya fue anulado.');

            $bloqueado->estado = EstadoCertificado::Anulado;
            $bloqueado->anulado_en = now();
            $bloqueado->anulado_por = $actor->id;
            $bloqueado->motivo_anulacion = $motivoLimpio !== '' ? $motivoLimpio : null;
            $bloqueado->save();

            AuditLog::record(
                'certificado_anulado',
                Certificado::class,
                $bloqueado->id,
                ['codigo' => $bloqueado->codigo, 'matricula_id' => $bloqueado->matricula_id],
                $actor->id,
            );

            return $bloqueado->load(['estudiante', 'curso', 'convocatoria', 'emisor', 'anulador']);
        });

        // Fuera de la transacción: un fallo de la cola nunca deshace la anulación.
        app(CorreoCertificados::class)->encolarAnulacionSiAutomatico($anulado);

        return $anulado;
    }

    /** Borrado definitivo de un certificado ya anulado: su código deja de existir también en la verificación pública. */
    public function eliminar(Certificado $certificado, User $actor): void
    {
        DB::transaction(function () use ($certificado, $actor): void {
            /** @var Certificado $bloqueado */
            $bloqueado = Certificado::query()->lockForUpdate()->findOrFail($certificado->id);

            abort_if($bloqueado->estado !== EstadoCertificado::Anulado, 409, 'Solo se puede eliminar un certificado anulado. Anúlalo primero.');

            $bloqueado->delete();

            AuditLog::record(
                'certificado_eliminado',
                Certificado::class,
                $bloqueado->id,
                ['codigo' => $bloqueado->codigo, 'matricula_id' => $bloqueado->matricula_id],
                $actor->id,
            );
        });
    }

    /**
     * Consulta pública por código sin exponer datos personales (solo iniciales abreviadas).
     *
     * @return array{valido: bool, estado: string, codigo: string, curso: string, duracion_horas: int|null, edicion: string|null, fecha_emision: string, titular_abreviado: string}|null
     */
    public function verificarPublico(string $codigo): ?array
    {
        $normalizado = strtoupper(trim($codigo));
        if (preg_match('/\A[A-Z0-9-]{4,32}\z/', $normalizado) !== 1) {
            return null;
        }

        $certificado = Certificado::query()
            ->with(['curso', 'estudiante', 'convocatoria'])
            ->where('codigo', $normalizado)
            ->first();

        if ($certificado === null) {
            return null;
        }

        return [
            'valido' => $certificado->estado === EstadoCertificado::Emitido,
            'estado' => $certificado->estado->value,
            'codigo' => $certificado->codigo,
            'curso' => $certificado->curso->nombre ?? 'Curso institucional',
            'duracion_horas' => $certificado->curso?->duracion_horas !== null ? (int) $certificado->curso->duracion_horas : null,
            'edicion' => $certificado->convocatoria?->codigo,
            'fecha_emision' => HoraLocal::formato($certificado->emitido_en, 'Y-m-d'),
            'titular_abreviado' => $certificado->titularAbreviado(),
        ];
    }

    /**
     * Vista previa de la elegibilidad de una matrícula (sin emitir): bloqueos y si el actor puede emitir con excepción.
     *
     * @return array{elegible: bool, bloqueos: list<array{codigo: string, mensaje: string}>, puede_excepcion: bool, certificado_vigente: string|null, correo: array{automatico: bool, destino: string|null}}
     */
    public function vistaPrevia(Matricula $matricula, User $actor): array
    {
        $matricula->loadMissing(['convocatoria', 'obligacionPago.transacciones', 'estudiante']);
        $bloqueos = $this->elegibilidad->bloqueos($matricula);
        $vigente = Certificado::query()->where('matricula_id', $matricula->id)->where('estado', EstadoCertificado::Emitido->value)->value('codigo');

        return ['elegible' => $bloqueos === [] && $vigente === null, 'bloqueos' => $bloqueos, 'puede_excepcion' => $actor->hasRole('admin'), 'certificado_vigente' => is_string($vigente) ? $vigente : null,
            'correo' => app(CorreoCertificados::class)->avisoAlEmitir($matricula->estudiante?->email)];
    }

}
