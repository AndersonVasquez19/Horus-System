<?php

declare(strict_types=1);

namespace App\Services;

use App\Console\Commands\ProcesarVencimientosReclamaciones;
use App\Models\CuotaObligacion;
use App\Models\MensajeContacto;
use App\Models\NotificacionInterna;
use App\Models\ObligacionPago;
use App\Models\User;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Spatie\Permission\Models\Permission;

/**
 * Recordatorios operativos del scheduler (Ola 3): cuotas por vencer, mora, lista de espera y mensajes de contacto sin atender.
 * Los plazos del Libro de Reclamaciones corren en {@see ProcesarVencimientosReclamaciones}.
 *
 * Registra {@see NotificacionInterna} en la campana del panel para el personal con el permiso correspondiente.
 * Apagado por defecto (`recordatorios.internos_enabled=false`).
 */
class RecordatoriosService
{
    public function __construct(
        private readonly GestionPagos $pagos,
    ) {}

    /**
     * @return array{cuotas: int, mensajes: int, externos: int, mora: int, espera: int, omitido_desactivado?: bool}
     */
    public function ejecutar(bool $dryRun = false, int $limit = 200): array
    {
        if (config('recordatorios.internos_enabled') !== true) {
            return ['cuotas' => 0, 'mensajes' => 0, 'externos' => 0, 'mora' => 0, 'espera' => 0, 'omitido_desactivado' => true];
        }

        $hoyLima = HoraLocal::ahora()->startOfDay();
        $hoyIso = $hoyLima->toDateString();
        $utcHoy = now('UTC')->toDateString();

        $conteos = ['cuotas' => 0, 'mensajes' => 0, 'externos' => 0, 'mora' => 0, 'espera' => 0];

        $this->procesarCuotas($hoyLima, $hoyIso, $utcHoy, $dryRun, $limit, $conteos);
        $this->procesarMora($hoyIso, $utcHoy, $dryRun, $conteos);
        $this->procesarEspera($hoyIso, $utcHoy, $dryRun, $conteos);
        $this->procesarMensajes($hoyIso, $utcHoy, $dryRun, $conteos);

        return $conteos;
    }

    /**
     * @param  array{cuotas: int, mensajes: int, externos: int, mora: int, espera: int}  $conteos
     */
    private function procesarCuotas(CarbonImmutable $hoyLima, string $hoyIso, string $utcHoy, bool $dryRun, int $limit, array &$conteos): void
    {
        $dias = max(1, Entrada::entero(config('recordatorios.cuotas_anticipacion_dias', 3)));
        $limiteFecha = $hoyLima->addDays($dias)->toDateString();

        $obligaciones = ObligacionPago::query()
            ->where('estado', 'vigente')
            ->with(['matricula.estudiante', 'cuotas' => fn ($q) => $q->orderBy('numero')])
            ->whereHas('cuotas', fn ($q) => $q->whereBetween('vence', [$hoyIso, $limiteFecha]))
            ->orderBy('id') // determinista: sin orden, el tope `limit` dejaba fuera obligaciones distintas en cada corrida
            ->limit($limit)
            ->get();

        $destinatarios = $this->usuariosConPermiso('pagos.ver');

        foreach ($obligaciones as $obligacion) {
            $saldos = $this->pagos->saldos($obligacion);
            if ($saldos['confirmado'] >= $saldos['total']) {
                continue;
            }

            $pagadoPorCuota = $this->pagos->pagadoPorCuota($obligacion);
            $proxima = null;
            foreach ($obligacion->cuotas as $cuota) {
                $monto = GestionPagos::leer($cuota->monto);
                $saldo = $monto - ($pagadoPorCuota[$cuota->id] ?? 0);
                if ($saldo > 0) {
                    $vence = substr((string) $cuota->vence, 0, 10);
                    if ($vence >= $hoyIso && $vence <= $limiteFecha) {
                        $proxima = ['cuota' => $cuota, 'saldo' => GestionPagos::formato($saldo), 'vence' => $vence];
                    }

                    break;
                }
            }

            if ($proxima === null) {
                continue;
            }

            /** @var CuotaObligacion $cuota */
            $cuota = $proxima['cuota'];
            $vinculo = '/admin/academico/matriculas/'.$obligacion->matricula_id;
            $titulo = "Cuota #{$cuota->numero} por vencer ({$proxima['vence']})";

            if ($this->yaNotificadoHoy('recordatorio_cuota', $vinculo, $titulo, $utcHoy)) {
                continue;
            }

            $conteos['cuotas']++;
            if ($dryRun) {
                continue;
            }

            $est = $obligacion->matricula?->estudiante;
            $nombreEst = $est ? trim($est->nombres.' '.$est->apellidos) : 'Estudiante';
            $mensaje = "{$nombreEst} tiene la cuota #{$cuota->numero} por S/ {$proxima['saldo']} con vencimiento el {$proxima['vence']}.";

            $this->notificarUsuarios(
                $destinatarios,
                'recordatorio_cuota',
                $titulo,
                $mensaje,
                $vinculo,
            );
        }
    }

    /**
     * Resumen diario de los pagos vencidos: una sola notificación por día, no una por obligación. Solo al personal con `pagos.ver`,
     * sin nombres ni importes hacia terceros (no hay espejo externo: el texto interno lleva las cifras).
     *
     * @param  array{cuotas: int, mensajes: int, externos: int, mora: int, espera: int}  $conteos
     */
    private function procesarMora(string $hoyIso, string $utcHoy, bool $dryRun, array &$conteos): void
    {
        $vinculo = '/admin/academico/matriculas?estado_cobro=con_saldo';
        if ($this->yaNotificadoHoy('recordatorio_mora', $vinculo, null, $utcHoy)) {
            return;
        }

        $r = $this->pagos->resumenVencido();
        if ($r['obligaciones'] === 0) {
            return;
        }

        $conteos['mora'] = $r['obligaciones'];
        if ($dryRun) {
            return;
        }

        $mensaje = "{$r['obligaciones']} obligación(es) con cuotas vencidas por S/ {$r['monto_vencido']}.";
        foreach ($this->usuariosConPermiso('pagos.ver') as $usuario) {
            NotificacionInterna::crearPersonal($usuario->id, [
                'titulo' => "Pagos vencidos: {$r['obligaciones']} obligación(es)",
                'mensaje' => $mensaje,
                'tipo' => 'recordatorio_mora',
                'vinculo' => $vinculo,
            ]);
        }
    }

    /**
     * Aviso diario de ediciones con cupo libre y personas en lista de espera (Fase 3.7): una notificación por usuario y día para quien
     * puede matricular. Solo cantidades y códigos de edición, sin datos de los estudiantes.
     *
     * @param  array{cuotas: int, mensajes: int, externos: int, mora: int, espera: int}  $conteos
     */
    private function procesarEspera(string $hoyIso, string $utcHoy, bool $dryRun, array &$conteos): void
    {
        $vinculo = '/admin/academico/convocatorias';
        if ($this->yaNotificadoHoy('recordatorio_espera', $vinculo, null, $utcHoy)) {
            return;
        }

        $ediciones = app(GestionListaEspera::class)->edicionesConCupoYEspera();
        if ($ediciones === []) {
            return;
        }

        $conteos['espera'] = count($ediciones);
        if ($dryRun) {
            return;
        }

        $codigos = implode(', ', array_map(fn (array $e): string => $e['codigo'], array_slice($ediciones, 0, 5)));
        $n = count($ediciones);
        foreach ($this->usuariosConPermiso('matriculas.crear') as $usuario) {
            NotificacionInterna::crearPersonal($usuario->id, [
                'titulo' => "Lista de espera: {$n} convocatoria(s) con cupo libre",
                'mensaje' => "Hay cupo y personas esperando en: {$codigos}. Matricula a quien sigue en la lista.",
                'tipo' => 'recordatorio_espera',
                'vinculo' => $vinculo,
            ]);
        }
    }

    /**
     * @param  array{cuotas: int, mensajes: int, externos: int, mora: int, espera: int}  $conteos
     */
    private function procesarMensajes(string $hoyIso, string $utcHoy, bool $dryRun, array &$conteos): void
    {
        $horas = max(1, Entrada::entero(config('recordatorios.mensajes_sin_atender_horas', 24)));
        $pendientes = MensajeContacto::query()
            ->where('estado', MensajeContacto::ESTADO_NUEVO)
            ->where('created_at', '<=', now()->subHours($horas))
            ->count();

        if ($pendientes === 0) {
            return;
        }

        $vinculo = '/admin/academico/reclamaciones?vista=mensajes';
        $titulo = "Mensajes de contacto sin atender ({$pendientes})";
        if ($this->yaNotificadoHoy('recordatorio_contacto', $vinculo, null, $utcHoy)) {
            return;
        }

        $conteos['mensajes'] = $pendientes;
        if ($dryRun) {
            return;
        }

        $destinatarios = $this->usuariosConPermiso('reclamaciones.ver');
        $mensaje = "Hay {$pendientes} mensaje(s) desde Contáctanos con más de {$horas} horas sin atender.";

        $this->notificarUsuarios(
            $destinatarios,
            'recordatorio_contacto',
            $titulo,
            $mensaje,
            $vinculo,
        );
    }

    /**
     * @param  Collection<int, User>  $usuarios
     */
    private function notificarUsuarios(
        Collection $usuarios,
        string $tipoNotificacion,
        string $titulo,
        string $mensaje,
        string $vinculo,
    ): void {
        foreach ($usuarios as $usuario) {
            NotificacionInterna::crearPersonal($usuario->id, [
                'titulo' => $titulo,
                'mensaje' => $mensaje,
                'tipo' => $tipoNotificacion,
                'vinculo' => $vinculo,
            ]);
        }
    }

    /** @return Collection<int, User> */
    private function usuariosConPermiso(string $permiso): Collection
    {
        if (! Permission::query()->where('name', $permiso)->where('guard_name', 'web')->exists()) {
            return collect();
        }

        return User::permission($permiso)->get()->filter(fn (User $u): bool => ! $u->estaSuspendido())->values();
    }

    private function yaNotificadoHoy(string $tipo, string $vinculo, ?string $titulo, string $utcHoy): bool
    {
        return NotificacionInterna::query()
            ->where('tipo', $tipo)
            ->where('vinculo', $vinculo)
            ->when($titulo !== null, fn ($q) => $q->where('titulo', $titulo))
            ->whereDate('created_at', $utcHoy)
            ->exists();
    }
}
