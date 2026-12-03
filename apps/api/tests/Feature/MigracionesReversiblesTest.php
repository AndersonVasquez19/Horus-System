<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\MigracionesPorPrueba;
use Tests\TestCase;

/**
 * Todas las migraciones se aplican y se revierten sin error sobre SQLite en memoria.
 *
 * Antes esta comprobación ocurría de paso, después de cada prueba con `DatabaseMigrations` (cientos de veces por ejecución).
 * {@see MigracionesPorPrueba} quitó ese rollback repetido; aquí se hace una vez y de forma explícita.
 */
final class MigracionesReversiblesTest extends TestCase
{
    public function test_todas_las_migraciones_se_aplican_y_se_revierten(): void
    {
        $this->assertIsolatedTestDatabase();

        $this->artisan('migrate:fresh')->assertSuccessful();
        $this->assertTrue(Schema::hasTable('matriculas'));
        $aplicadas = DB::table('migrations')->count();
        $this->assertGreaterThan(0, $aplicadas);

        $this->artisan('migrate:rollback', ['--step' => $aplicadas])->assertSuccessful();

        $this->assertSame(0, DB::table('migrations')->count());
        $this->assertFalse(Schema::hasTable('matriculas'));
    }
}
