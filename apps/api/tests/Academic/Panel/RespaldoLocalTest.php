<?php

declare(strict_types=1);

use Illuminate\Process\PendingProcess;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;

/*
 * Respaldo local (`horus:respaldo`). SIEMPRE con Process::fake y Storage::fake: nunca se ejecuta pg_dump ni se toca una base
 * real. La conexión PostgreSQL de las pruebas es solo una configuración ficticia que el servicio lee.
 */

const CLAVE_FALSA = 'clave-falsa-NO-debe-aparecer-9f3a';

beforeEach(function (): void {
    Storage::fake('local');
    config([
        'respaldo.conexion' => 'pg_respaldo',
        'database.connections.pg_respaldo' => [
            'driver' => 'pgsql', 'host' => 'bd.interna.test', 'port' => '5432', 'database' => 'horus_prueba',
            'username' => 'usuario_prueba', 'password' => CLAVE_FALSA, 'sslmode' => 'prefer',
        ],
        'respaldo.retencion_dias' => 14,
        'respaldo.minimo' => 3,
    ]);
    // 07:00 UTC = 02:00 en Lima → horus-20261123-020000.dump
    Carbon::setTestNow(Carbon::parse('2026-11-23 07:00:00', 'UTC'));
});

afterEach(fn () => Carbon::setTestNow());

function nombreDeHoy(): string
{
    return 'horus-20261123-020000.dump';
}

/** Deja un archivo de volcado de mentira con una antigüedad dada (días). */
function copiaFalsa(string $nombre, int $dias, string $contenido = 'volcado'): void
{
    $disco = Storage::disk('local');
    $disco->put('respaldos/'.$nombre, $contenido);
    $disco->put('respaldos/'.$nombre.'.sha256', hash('sha256', $contenido).'  '.$nombre."\n");
    touch($disco->path('respaldos/'.$nombre), now()->subDays($dias)->getTimestamp());
}

describe('comando horus:respaldo', function (): void {
    it('crea la copia, su suma SHA-256 y pasa la contraseña solo por el entorno del proceso', function (): void {
        Process::fake(['*' => Process::result(exitCode: 0)]);
        // El pg_dump falso no escribe: se deja el temporal que escribiría.
        Storage::disk('local')->put('respaldos/'.nombreDeHoy().'.tmp', 'contenido-del-volcado');

        $this->artisan('horus:respaldo')->expectsOutputToContain(nombreDeHoy())->assertSuccessful();

        $disco = Storage::disk('local');
        expect($disco->exists('respaldos/'.nombreDeHoy()))->toBeTrue()
            ->and($disco->exists('respaldos/'.nombreDeHoy().'.tmp'))->toBeFalse()
            ->and($disco->get('respaldos/'.nombreDeHoy().'.sha256'))->toContain(hash('sha256', 'contenido-del-volcado'));

        Process::assertRan(function (PendingProcess $p): bool {
            $linea = is_array($p->command) ? implode(' ', $p->command) : (string) $p->command;

            return str_contains($linea, '--format=custom')
                && str_contains($linea, '--dbname=horus_prueba')
                && ! str_contains($linea, CLAVE_FALSA)
                && ($p->environment['PGPASSWORD'] ?? null) === CLAVE_FALSA;
        });
    });

    it('si pg_dump falla no publica nada y no filtra credenciales ni la salida del proceso', function (): void {
        Process::fake(['*' => Process::result(output: 'host bd.interna.test', errorOutput: 'password '.CLAVE_FALSA, exitCode: 1)]);
        Storage::disk('local')->put('respaldos/'.nombreDeHoy().'.tmp', 'parcial');

        $this->artisan('horus:respaldo')
            ->doesntExpectOutputToContain(CLAVE_FALSA)
            ->doesntExpectOutputToContain('bd.interna.test')
            ->expectsOutputToContain('pg_dump terminó con error')
            ->assertFailed();

        expect(Storage::disk('local')->allFiles())->toBe([]);
    });

    it('rechaza un volcado vacío', function (): void {
        Process::fake(['*' => Process::result(exitCode: 0)]);

        $this->artisan('horus:respaldo')->expectsOutputToContain('quedó vacío')->assertFailed();

        expect(Storage::disk('local')->allFiles())->toBe([]);
    });

    it('se niega con un motor que no es PostgreSQL y no ejecuta nada', function (): void {
        config(['respaldo.conexion' => null]); // la conexión por defecto de la prueba es SQLite
        Process::fake();

        $this->artisan('horus:respaldo')->expectsOutputToContain('solo está disponible con PostgreSQL')->assertFailed();

        Process::assertNothingRan();
    });

    it('no usa un disco público', function (): void {
        config(['respaldo.disco' => 'public']);
        Process::fake();

        $this->artisan('horus:respaldo')->expectsOutputToContain('privado')->assertFailed();

        Process::assertNothingRan();
    });

    it('aplica la retención conservando las copias mínimas y sin tocar archivos ajenos', function (): void {
        copiaFalsa('horus-20261122-020000.dump', 1);
        copiaFalsa('horus-20261001-020000.dump', 53);
        copiaFalsa('horus-20260901-020000.dump', 83);
        copiaFalsa('horus-20260801-020000.dump', 113);
        copiaFalsa('horus-20260701-020000.dump', 143);
        Storage::disk('local')->put('respaldos/notas.txt', 'ajeno');
        Process::fake();

        $this->artisan('horus:respaldo', ['--solo-podar' => true])->assertSuccessful();

        $disco = Storage::disk('local');
        expect($disco->exists('respaldos/horus-20261122-020000.dump'))->toBeTrue()
            ->and($disco->exists('respaldos/horus-20261001-020000.dump'))->toBeTrue()
            ->and($disco->exists('respaldos/horus-20260901-020000.dump'))->toBeTrue()
            ->and($disco->exists('respaldos/horus-20260801-020000.dump'))->toBeFalse()
            ->and($disco->exists('respaldos/horus-20260801-020000.dump.sha256'))->toBeFalse()
            ->and($disco->exists('respaldos/horus-20260701-020000.dump'))->toBeFalse()
            ->and($disco->get('respaldos/notas.txt'))->toBe('ajeno');
        Process::assertNothingRan();
    });

    it('con --simular no crea ni borra nada', function (): void {
        copiaFalsa('horus-20261122-020000.dump', 1);
        copiaFalsa('horus-20260101-020000.dump', 300);
        copiaFalsa('horus-20260102-020000.dump', 299);
        copiaFalsa('horus-20260103-020000.dump', 298);
        Process::fake();

        $this->artisan('horus:respaldo', ['--simular' => true])->expectsOutputToContain('Simulación')->assertSuccessful();

        expect(Storage::disk('local')->files('respaldos'))->toHaveCount(8); // 4 copias + 4 sumas
        Process::assertNothingRan();
    });
});
