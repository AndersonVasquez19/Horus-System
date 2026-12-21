<?php

declare(strict_types=1);

use App\Models\AuditLog;
use App\Models\Certificado;
use App\Models\Matricula;
use App\Models\TransaccionPago;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/*
 * Informe de evaluación del 20/12/2026, falla 4: anular un pago dejaba «Emitido» el certificado de la matrícula. El reverso
 * avisa (`certificado_vigente` en el detalle) y, si se pide con `anular_certificado`, lo anula en la misma operación; para
 * eso exige además `certificados.anular`. Sin la casilla, el certificado sigue como estaba.
 */

beforeEach(function (): void {
    Storage::fake('local');
    config(['panel.aprobacion_reverso_umbral' => 0]);
});

require_once __DIR__.'/ayudantes-pagos.php';

function rcCertificado(Matricula $m): Certificado
{
    return Certificado::query()->create(['identificador' => (string) Str::uuid(), 'codigo' => 'HG-'.Str::upper(Str::random(8)), 'matricula_id' => $m->id,
        'estudiante_id' => $m->estudiante_id, 'curso_id' => $m->curso_id, 'estado' => 'emitido', 'emitido_en' => now()]);
}

/** Matrícula con un pago confirmado y un certificado emitido; devuelve [matrícula, certificado, transacción]. */
function rcEscenario(object $t, $admin, string $dni): array
{
    $m = pagoMatricula($dni);
    $id = pagoObligacion($t, $admin, $m);
    pagoRegistrar($t, $admin, $id, '100', 'clave-'.$dni, ['confirmar' => true])->assertCreated();

    return [$m, rcCertificado($m), TransaccionPago::query()->where('tipo', 'pago')->latest('id')->firstOrFail()->identificador];
}

it('el detalle del cobro avisa del certificado vigente y la matrícula lo expone', function (): void {
    $admin = $this->usuarioConRol('admin');
    [$m, $cert] = rcEscenario($this, $admin, '61000001');

    $this->panelComo($admin, 'GET', "academico/matriculas/{$m->id}/obligacion")->assertOk()->assertJsonPath('data.certificado_vigente', $cert->codigo);
    $this->panelComo($admin, 'GET', "academico/matriculas/{$m->id}")->assertOk()->assertJsonPath('data.certificado_vigente', $cert->codigo);
});

it('al anular el pago con la casilla marcada anula también el certificado y lo audita', function (): void {
    $admin = $this->usuarioConRol('admin');
    [$m, $cert, $tx] = rcEscenario($this, $admin, '61000002');

    $this->panelComo($admin, 'POST', "academico/pagos/transacciones/{$tx}/reversar", ['motivo' => 'Se devuelve el Yape', 'anular_certificado' => true])->assertOk();

    expect($cert->fresh()->estado->value)->toBe('anulado')
        ->and(AuditLog::query()->where('action', 'certificado_anulado')->where('model_id', $cert->id)->exists())->toBeTrue();
    $this->panelComo($admin, 'GET', "academico/matriculas/{$m->id}")->assertOk()->assertJsonPath('data.certificado_vigente', null);
});

it('sin la casilla el certificado sigue emitido', function (): void {
    $admin = $this->usuarioConRol('admin');
    [, $cert, $tx] = rcEscenario($this, $admin, '61000003');

    $this->panelComo($admin, 'POST', "academico/pagos/transacciones/{$tx}/reversar", ['motivo' => 'Se devuelve el Yape'])->assertOk();

    expect($cert->fresh()->estado->value)->toBe('emitido');
});

it('pedir la anulación del certificado sin permiso para anularlo se rechaza y no reversa el pago', function (): void {
    $admin = $this->usuarioConRol('admin');
    [, $cert, $tx] = rcEscenario($this, $admin, '61000004');
    $operador = pagoOperador($this, 'rev@example.invalid', ['pagos.ver', 'pagos.reversar']);

    $this->panelComo($operador, 'POST', "academico/pagos/transacciones/{$tx}/reversar", ['motivo' => 'Se devuelve el Yape', 'anular_certificado' => true])->assertForbidden();

    expect($cert->fresh()->estado->value)->toBe('emitido')
        ->and(TransaccionPago::query()->where('tipo', 'reverso')->exists())->toBeFalse();

    // El mismo operador sí puede reversar sin pedir la anulación: el 403 venía solo del permiso de certificados.
    $this->panelComo($operador, 'POST', "academico/pagos/transacciones/{$tx}/reversar", ['motivo' => 'Se devuelve el Yape'])->assertOk();
    expect($cert->fresh()->estado->value)->toBe('emitido');
});

it('rechaza un valor no booleano en anular_certificado', function (): void {
    $admin = $this->usuarioConRol('admin');
    [, , $tx] = rcEscenario($this, $admin, '61000005');

    $this->panelComo($admin, 'POST', "academico/pagos/transacciones/{$tx}/reversar", ['motivo' => 'Se devuelve el Yape', 'anular_certificado' => 'quizas'])
        ->assertUnprocessable()->assertJsonValidationErrors('anular_certificado');
});
