<?php

declare(strict_types=1);

use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/*
 * Ayudantes compartidos por las pruebas de pagos (PagosTest, PagosPdfTest, PagosSecretariaTest, MatriculaConPagoTest). Viven fuera de PagosTest.php
 * para que cada archivo los cargue con require_once: en paralelo un proceso puede ejecutar PagosPdfTest sin haber cargado
 * PagosTest, y antes fallaba con «Call to undefined function». El nombre no termina en Test.php, así que Pest no lo recoge.
 */

function pagoMatricula(string $dni = '60000001'): Matricula
{
    static $n = 0;
    $n++;
    $curso = Curso::create(['codigo' => 'PAG-'.$n, 'nombre' => 'Curso '.$n, 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 10,
        'precio' => 100, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 50, 'cupos_disponibles' => 50, 'estado' => 'activo']);
    $c = new Convocatoria(['nombre' => null, 'modalidad' => 'virtual', 'fecha_inicio' => now()->subDay()->toDateString(), 'fecha_fin' => now()->addDays(30)->toDateString(), 'cupos_maximos' => 40]);
    $c->identificador = (string) Str::uuid();
    $c->codigo = 'CNV-2026-6'.str_pad((string) $n, 3, '0', STR_PAD_LEFT);
    $c->curso_id = $curso->id;
    $c->estado = 'en_curso';
    $c->cupos_disponibles = 40;
    $c->revision = 1;
    $c->save();
    $e = Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Quispe', 'estado' => 'activo']);

    return Matricula::create(['estudiante_id' => $e->id, 'curso_id' => $curso->id, 'convocatoria_id' => $c->id, 'fecha_matricula' => now()->toDateString(), 'estado' => 'pendiente', 'monto_pagado' => 0]);
}

function pagoObligacion(object $t, $usuario, Matricula $m, string $plan = 'completo', string $total = '300.00', array $cuotas = []): string
{
    $r = (fn () => $this->panelComo($usuario, 'POST', "academico/matriculas/{$m->id}/obligacion", ['concepto' => 'Matrícula y mensualidades', 'plan' => $plan, 'monto_total' => $total, ...($cuotas ? ['cuotas' => $cuotas] : [])]))->call($t);
    $r->assertCreated();

    return $r->json('data.identificador');
}

function pagoRegistrar(object $t, $usuario, string $obligacion, string $monto, string $clave, array $extra = [])
{
    $metodoDefecto = ($extra['confirmar'] ?? false) === true ? 'efectivo' : 'yape';

    return (fn () => $this->panelComo($usuario, 'POST', "academico/pagos/obligaciones/{$obligacion}/pagos", ['metodo' => $metodoDefecto, 'monto' => $monto, 'fecha_pago' => now('America/Lima')->toDateString(), 'referencia' => 'OP-12345', ...$extra], ['Idempotency-Key' => $clave]))->call($t);
}

/** Adjunta una captura de comprobante (multipart, como lo hace el BFF) y devuelve la respuesta. */
function pagoComprobante(object $t, $usuario, string $tx, ?UploadedFile $archivo = null)
{
    return (fn () => $this->actingAs($usuario)->post('/api/panel/v1/academico/pagos/transacciones/'.$tx.'/comprobante',
        ['imagen' => $archivo ?? UploadedFile::fake()->image('captura.png', 300, 400)],
        ['X-Horus-Web-Token' => self::TOKEN_BFF, 'Accept' => 'application/json']))->call($t);
}

/**
 * Persona con permisos de pagos concedidos A MANO (los roles coordinador y secretaria ya no los traen: solo admin). Modela una
 * delegación explícita del administrador.
 *
 * @param  list<string>  $permisos
 */
function pagoOperador(object $t, string $email, array $permisos): User
{
    (fn () => $this->seed(RolesAndPermissionsSeeder::class))->call($t);
    $u = User::factory()->create(['email' => $email]);
    $u->givePermissionTo(['panel.academico.acceder', ...$permisos]);

    return $u;
}

/** Registra un pago directamente sobre la matrícula (sin obligación previa). */
function pagoDeMatricula(object $t, $usuario, int $matricula, string $monto, string $clave, array $extra = [])
{
    return (fn () => $this->panelComo($usuario, 'POST', "academico/matriculas/{$matricula}/pagos", ['metodo' => 'yape', 'monto' => $monto, 'fecha_pago' => now('America/Lima')->toDateString(), 'referencia' => 'OP-77001', ...$extra], ['Idempotency-Key' => $clave]))->call($t);
}

/** @return array{0: Convocatoria, 1: Estudiante} edición abierta de un curso de S/ 250.00 y un estudiante activo */
function cpEscenario(int $cupos = 20, string $dni = '90000001'): array
{
    static $n = 0;
    $n++;
    $curso = Curso::create(['codigo' => 'CPG-'.$n, 'nombre' => 'Curso de Excel '.$n, 'descripcion' => 'x', 'categoria' => 'tecnologia', 'duracion_horas' => 30,
        'precio' => 250, 'modalidad' => 'virtual', 'horario' => 'Lun', 'cupos_maximos' => 50, 'cupos_disponibles' => 50, 'estado' => 'activo']);
    $c = new Convocatoria(['nombre' => null, 'modalidad' => 'virtual', 'fecha_inicio' => now()->addDay()->toDateString(), 'fecha_fin' => now()->addDays(40)->toDateString(), 'cupos_maximos' => 20]);
    $c->identificador = (string) Str::uuid();
    $c->codigo = 'CNV-2026-3'.str_pad((string) $n, 3, '0', STR_PAD_LEFT);
    $c->curso_id = $curso->id;
    $c->estado = 'abierta';
    $c->cupos_disponibles = $cupos;
    $c->revision = 1;
    $c->save();

    return [$c, Estudiante::create(['dni' => $dni, 'nombres' => 'Ana', 'apellidos' => 'Quispe', 'estado' => 'activo'])];
}

/** Envía el formulario multipart como lo hace el BFF. */
function cpEnviar(object $t, ?User $usuario, array $datos, ?string $clave = 'clave-caja-0001', bool $conImagen = true)
{
    $cuerpo = $datos + ($conImagen ? ['imagen' => UploadedFile::fake()->image('yape.png', 300, 500)] : []);
    $cabeceras = ['X-Horus-Web-Token' => 'token-de-servicio-del-bff-para-pruebas-0123456789', 'Accept' => 'application/json'] + ($clave === null ? [] : ['Idempotency-Key' => $clave]);

    return (fn () => ($usuario === null ? $this : $this->actingAs($usuario))->post('/api/panel/v1/academico/matriculas/con-pago', $cuerpo, $cabeceras))->call($t);
}

function cpDatos(Convocatoria $c, Estudiante $e, array $extra = []): array
{
    return ['estudiante_id' => $e->id, 'convocatoria' => $c->identificador, 'fecha_pago' => now('America/Lima')->toDateString(), 'referencia' => 'OP-998877', ...$extra];
}
