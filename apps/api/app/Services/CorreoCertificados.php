<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\EstadoCertificado;
use App\Jobs\EnviarCertificadoCorreo;
use App\Mail\CertificadoAnuladoMail;
use App\Mail\CertificadoEmitidoMail;
use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\User;
use App\Support\Entrada;
use App\Support\UrlWeb;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Envío del certificado por correo al estudiante, con el PDF adjunto.
 *
 * Dos avisos: `emitido` (certificado vigente, con el enlace público de verificación) y `anulado` (certificado anulado con su sello, sin
 * el motivo de la anulación, que es interno). Apagado por defecto (`CERTIFICADO_MAIL_ENABLED`). La emisión se envía con el botón
 * «Enviar por correo» (`certificados.emitir`) o, solo si `CERTIFICADO_MAIL_AUTO` está activo, al emitir; la anulación, solo si
 * `CERTIFICADO_MAIL_AUTO_ANULACION` está activo, al anular (manual o por eliminar la matrícula). El envío va por la cola, con cuatro
 * intentos, y deja constancia (`correo_enviado_at` / `correo_anulacion_enviado_at`, auditoría) sin guardar la dirección. Un reenvío es una
 * decisión explícita del personal y también queda auditado.
 */
final class CorreoCertificados
{
    public const EMITIDO = 'emitido';

    public const ANULADO = 'anulado';

    public function habilitado(): bool
    {
        $remitente = strtolower(Entrada::texto(config('mail.from.address')));

        return config('certificado-mail.enabled') === true
            && filter_var($remitente, FILTER_VALIDATE_EMAIL) !== false
            && ! Str::endsWith($remitente, ['@example.com', '@example.org', '@example.net'])
            && preg_match('/[\r\n<>]/', Entrada::texto(config('mail.from.name'))) !== 1;
    }

    public function automatico(): bool
    {
        return $this->habilitado() && config('certificado-mail.auto') === true;
    }

    public function automaticoAnulacion(): bool
    {
        return $this->habilitado() && config('certificado-mail.auto_anulacion') === true;
    }

    /** Valida y encola el envío pedido por el personal: el aviso que corresponde al estado actual del certificado. */
    public function solicitar(User $actor, Certificado $certificado): void
    {
        abort_unless($this->habilitado(), 409, 'El envío de certificados por correo no está activado.');
        $tipo = $certificado->estado === EstadoCertificado::Anulado ? self::ANULADO : self::EMITIDO;
        $certificado->loadMissing('estudiante');
        abort_if($this->destinatario($certificado) === null, 422, 'El estudiante no tiene un correo válido registrado.');

        if ($tipo === self::ANULADO) {
            $reenvio = $certificado->correo_anulacion_enviado_at !== null;
            if ($certificado->correo_anulacion_error !== null) {
                $certificado->forceFill(['correo_anulacion_error' => null])->save();
            }
        } else {
            $reenvio = $certificado->correo_enviado_at !== null;
            if ($certificado->correo_error !== null) {
                $certificado->forceFill(['correo_error' => null])->save();
            }
        }

        AuditLog::record($tipo === self::ANULADO ? 'certificado_anulacion_correo_solicitado' : 'certificado_correo_solicitado', Certificado::class, $certificado->id,
            ['codigo' => $certificado->codigo, 'reenvio' => $reenvio], $actor->id);
        $this->encolar($certificado, $tipo);
    }

    /** Al emitir: encola solo si el envío automático está activo y hay destinatario. Nunca interrumpe la emisión. */
    public function encolarSiAutomatico(Certificado $certificado, int $demoraSegundos = 0): void
    {
        if (! $this->automatico()) {
            return;
        }
        $this->encolarSiHayDestinatario($certificado, self::EMITIDO, $demoraSegundos);
    }

    /** Al anular: encola solo si el aviso automático de anulación está activo y hay destinatario. Nunca interrumpe la anulación. */
    public function encolarAnulacionSiAutomatico(Certificado $certificado): void
    {
        if (! $this->automaticoAnulacion()) {
            return;
        }
        $this->encolarSiHayDestinatario($certificado, self::ANULADO, 0);
    }

    /** Envía el correo. Lo llama el job; relee todo porque pasó tiempo desde que se encoló. */
    public function enviar(int $id, string $tipo = self::EMITIDO): void
    {
        $anulacion = $tipo === self::ANULADO;
        $certificado = Certificado::query()->with(['estudiante', 'curso', 'convocatoria'])->find($id);
        $estadoEsperado = $anulacion ? EstadoCertificado::Anulado : EstadoCertificado::Emitido;
        if ($certificado === null || $certificado->estado !== $estadoEsperado || ! $this->habilitado()) {
            return;
        }
        $correo = $this->destinatario($certificado);
        if ($correo === null) {
            $certificado->forceFill([$anulacion ? 'correo_anulacion_error' : 'correo_error' => 'sin_correo'])->save();

            return;
        }

        $pdf = app(PdfCertificado::class);
        $contenido = $pdf->contenido($certificado);
        $nombre = trim((string) $certificado->estudiante?->nombres);
        $curso = $certificado->curso->nombre ?? 'Curso institucional';

        if ($anulacion) {
            Mail::to($correo)->send(new CertificadoAnuladoMail($nombre, $curso, $certificado->codigo, $contenido, $pdf->nombreArchivo($certificado)));
            $certificado->forceFill(['correo_anulacion_enviado_at' => now(), 'correo_anulacion_error' => null])->save();
            AuditLog::record('certificado_anulacion_correo_enviado', Certificado::class, $certificado->id, ['codigo' => $certificado->codigo], null);

            return;
        }

        $url = UrlWeb::ruta('/verificar/'.$certificado->codigo);
        Mail::to($correo)->send(new CertificadoEmitidoMail(
            $nombre,
            $curso,
            $certificado->codigo,
            str_starts_with($url, 'http') ? $url : null,
            $contenido,
            $pdf->nombreArchivo($certificado),
        ));

        $certificado->forceFill(['correo_enviado_at' => now(), 'correo_error' => null])->save();
        AuditLog::record('certificado_correo_enviado', Certificado::class, $certificado->id, ['codigo' => $certificado->codigo], null);
    }

    public function marcarFallo(int $id, string $tipo = self::EMITIDO): void
    {
        if ($tipo === self::ANULADO) {
            Certificado::query()->whereKey($id)->update(['correo_anulacion_error' => 'fallo_envio']);
            AuditLog::record('certificado_anulacion_correo_fallido', Certificado::class, $id, [], null);

            return;
        }

        Certificado::query()->whereKey($id)->update(['correo_error' => 'fallo_envio']);
        AuditLog::record('certificado_correo_fallido', Certificado::class, $id, [], null);
    }

    private function encolarSiHayDestinatario(Certificado $certificado, string $tipo, int $demoraSegundos): void
    {
        try {
            $certificado->loadMissing('estudiante');
            if ($this->destinatario($certificado) !== null) {
                $this->encolar($certificado, $tipo, $demoraSegundos);
            }
        } catch (\Throwable) {
            Log::warning('certificado.mail', ['outcome' => 'queue_unavailable', 'tipo' => $tipo]);
        }
    }

    private function encolar(Certificado $certificado, string $tipo, int $demoraSegundos = 0): void
    {
        $trabajo = EnviarCertificadoCorreo::dispatch((int) $certificado->id, $tipo)
            ->onQueue(Entrada::texto(config('certificado-mail.queue', 'default')) ?: 'default')
            ->afterCommit();

        if ($demoraSegundos > 0) {
            $trabajo->delay($demoraSegundos);
        }
    }

    /**
     * Qué pasará con el correo al emitir, para el diálogo de confirmación: si el envío automático está activo y a qué
     * dirección (enmascarada: solo las dos primeras letras del usuario y el dominio).
     *
     * @return array{automatico: bool, destino: string|null}
     */
    public function avisoAlEmitir(?string $email): array
    {
        $correo = trim((string) $email);
        $valido = filter_var($correo, FILTER_VALIDATE_EMAIL) !== false;
        if (! $valido) {
            return ['automatico' => $this->automatico(), 'destino' => null];
        }
        [$usuario, $dominio] = explode('@', $correo, 2);

        return ['automatico' => $this->automatico(), 'destino' => mb_substr($usuario, 0, 2).'***@'.$dominio];
    }

    private function destinatario(Certificado $certificado): ?string
    {
        $correo = trim((string) $certificado->estudiante?->email);

        return filter_var($correo, FILTER_VALIDATE_EMAIL) !== false ? $correo : null;
    }
}
