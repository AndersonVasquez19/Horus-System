<?php

declare(strict_types=1);

namespace Tests\Concerns;

use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\DB;
use Tests\Feature\MigracionesReversiblesTest;

/**
 * `DatabaseMigrations` sin el `migrate:rollback` final cuando la base es SQLite `:memory:`.
 *
 * Para pruebas que necesitan commits y rollbacks reales (por eso no usan `RefreshDatabase`): cada prueba parte de un
 * `migrate:fresh` sobre una base vacía, igual que antes. Lo único que cambia es el cierre: en memoria la base desaparece con
 * la conexión, así que revertir las 100+ migraciones al terminar cada prueba solo duplicaba el tiempo. Los `down()` se
 * siguen comprobando, una sola vez, en {@see MigracionesReversiblesTest}.
 *
 * Fuera de `:memory:` (perfil PostgreSQL aislado, donde la base persiste entre pruebas) conserva el rollback original.
 */
trait MigracionesPorPrueba
{
    use DatabaseMigrations {
        runDatabaseMigrations as private runDatabaseMigrationsConRollback;
    }

    public function runDatabaseMigrations(): void
    {
        if (DB::connection()->getDriverName() !== 'sqlite' || DB::connection()->getDatabaseName() !== ':memory:') {
            $this->runDatabaseMigrationsConRollback();

            return;
        }

        $this->beforeRefreshingDatabase();
        $this->refreshTestDatabase();
        $this->afterRefreshingDatabase();

        $this->beforeApplicationDestroyed(function (): void {
            // Las pruebas con RefreshDatabase que corran después en este proceso deben migrar su propia base.
            RefreshDatabaseState::$migrated = false;
        });
    }
}
