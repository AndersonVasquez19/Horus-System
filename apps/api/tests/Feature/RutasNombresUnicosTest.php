<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RutasNombresUnicosTest extends TestCase
{
    /**
     * El contenedor de producción ejecuta «route:cache» al arrancar, y falla si dos rutas comparten nombre
     * (caída de horus-api del 28/11/2026). Las pruebas no cachean rutas, así que sin esta comprobación no se nota.
     */
    public function test_ningun_nombre_de_ruta_se_repite(): void
    {
        $nombres = [];
        foreach (Route::getRoutes()->getRoutes() as $ruta) {
            $nombre = $ruta->getName();
            // Los nombres que terminan en «.» son solo prefijos de grupo: Laravel les genera uno propio.
            if (is_string($nombre) && ! str_ends_with($nombre, '.')) {
                $nombres[] = $nombre;
            }
        }
        $repetidos = array_keys(array_filter(array_count_values($nombres), static fn (int $veces): bool => $veces > 1));

        $this->assertSame([], $repetidos);
    }
}
